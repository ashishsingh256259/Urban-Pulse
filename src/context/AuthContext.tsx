import React, { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { 
  User as FirebaseUser,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  AuthError
} from "firebase/auth";
import { auth } from "../lib/firebase";
import { UserProfile, UserRole } from "../types";
import { getUserProfile, setUserProfile } from "../services/firestoreService";

export interface AuthContextType {
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  role: UserRole;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, pass: string) => Promise<UserProfile>;
  signup: (email: string, pass: string, fullName: string, requestedRole?: UserRole) => Promise<UserProfile>;
  loginWithGoogle: (requestedRole?: UserRole) => Promise<UserProfile>;
  logout: () => Promise<void>;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<UserProfile>;
  refreshUserProfile: () => Promise<UserProfile | null>;
  authError: string | null;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Helper for user-friendly Firebase Auth error messages
export function formatAuthErrorMessage(error: unknown): string {
  if (!error) return "An unknown error occurred.";
  const err = error as AuthError;
  const code = err?.code || "";

  switch (code) {
    case "auth/operation-not-allowed":
      return "Email/Password sign-in is disabled in your Firebase Console. Please enable Email/Password under Authentication > Sign-in method in Firebase Console, or sign in using Google Sign-In.";
    case "auth/unauthorized-domain":
      return "The current domain (urban-pulse-blue.vercel.app) is not authorized in Firebase Console. To authorize: Go to Firebase Console > Authentication > Settings > Authorized Domains, and add 'urban-pulse-blue.vercel.app'.";
    case "auth/popup-blocked":
      return "Authentication popup was blocked by browser. Initiating secure redirect sign-in...";
    case "auth/invalid-email":
      return "The email address format is invalid.";
    case "auth/user-disabled":
      return "This account has been disabled by administrators.";
    case "auth/user-not-found":
    case "auth/invalid-credential":
    case "auth/wrong-password":
      return "Invalid email or password. Please verify credentials.";
    case "auth/email-already-in-use":
      return "An account is already registered with this email address.";
    case "auth/weak-password":
      return "The password is too weak. Please use at least 6 characters.";
    case "auth/too-many-requests":
      return "Access temporarily locked due to many failed attempts. Try again later.";
    case "auth/network-request-failed":
      return "Network connection issue. Please check your internet connectivity.";
    default:
      return err?.message ? err.message.replace(/^Firebase:\s*/, "") : "Authentication failed.";
  }
}

// Privileged roles are provisioned only by a trusted Firebase administrator.
export function determineRole(_email: string, _requestedRole?: UserRole): UserRole { return "citizen"; }
async function verifiedRole(account: FirebaseUser): Promise<UserRole> {
 const result=await account.getIdTokenResult();
 const claim=result.claims.role;
 return account.emailVerified && (claim==="admin"||claim==="municipal"||claim==="field_team") ? claim : "citizen";
}
async function loadProfile(account: FirebaseUser, displayName?: string): Promise<UserProfile> {
 const role=await verifiedRole(account);
 const existing=await getUserProfile(account.uid);
 const email=account.email||"";
 const name=displayName?.trim()||existing?.name||account.displayName||email.split("@")[0]||"Urban Citizen";
 const profile:UserProfile=existing?{...existing,uid:account.uid,email,role}:{uid:account.uid,email,name,fullName:name,role,points:0,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 if(!existing||existing.role!==role||existing.email!==email||displayName?.trim()){
  if(displayName?.trim()){profile.name=name;profile.fullName=name;}
  await setUserProfile(profile);
 }
 return profile;
}
export const AuthProvider: React.FC<{children:ReactNode}> = ({children})=>{
 const [user,setUser]=useState<FirebaseUser|null>(null);
 const [userProfile,setUserProfileState]=useState<UserProfile|null>(null);
 const [loading,setLoading]=useState(true);
 const [authError,setAuthError]=useState<string|null>(null);
 const clearAuthError=()=>setAuthError(null);
 useEffect(()=>{
  let generation=0;
  localStorage.removeItem("urbanpulse_active_profile");
  getRedirectResult(auth).catch(err=>setAuthError(formatAuthErrorMessage(err)));
  const unsubscribe=onIdTokenChanged(auth,async account=>{
   const current=++generation;
   setUser(null);setUserProfileState(null);setLoading(true);
   try{
    if(!account)return;
    const profile=await loadProfile(account);
    if(current===generation&&auth.currentUser?.uid===account.uid){setUser(account);setUserProfileState(profile);}
   }catch(err){if(current===generation)setAuthError(formatAuthErrorMessage(err));}
   finally{if(current===generation)setLoading(false);}
  });
  return()=>{generation++;unsubscribe();};
 },[]);
 const authenticate=async(operation:()=>Promise<{user:FirebaseUser}>,name?:string):Promise<UserProfile>=>{
  setAuthError(null);setLoading(true);
  try{
   const result=await operation();
   const profile=await loadProfile(result.user,name);
   if(auth.currentUser?.uid!==result.user.uid)throw new Error("Session ended.");
   setUser(result.user);setUserProfileState(profile);return profile;
  }catch(err){setUser(null);setUserProfileState(null);const message=formatAuthErrorMessage(err);setAuthError(message);throw new Error(message);}
  finally{setLoading(false);}
 };
 const login=(email:string,pass:string)=>authenticate(()=>signInWithEmailAndPassword(auth,email.trim(),pass));
 const signup=(email:string,pass:string,fullName:string,_requestedRole?:UserRole)=>authenticate(()=>createUserWithEmailAndPassword(auth,email.trim(),pass),fullName);
 const loginWithGoogle=async(_requestedRole?:UserRole)=>{
  const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});
  return authenticate(async()=>{try{return await signInWithPopup(auth,provider);}catch(err:any){if(err?.code==="auth/popup-blocked"){await signInWithRedirect(auth,provider);}throw err;}});
 };
 const logout=async()=>{
  try{await firebaseSignOut(auth);}finally{setUser(null);setUserProfileState(null);setAuthError(null);localStorage.removeItem("urbanpulse_active_profile");}
 };
 const updateUserProfile=async(updates:Partial<UserProfile>):Promise<UserProfile>=>{
  const account=auth.currentUser;
  if(!account||!userProfile||userProfile.uid!==account.uid)throw new Error("No active user session.");
  const role=await verifiedRole(account);
  // Ownership and privileged fields cannot be overridden by client update parameters.
  const merged:UserProfile={...userProfile,...updates,uid:account.uid,email:account.email||"",role,points:userProfile.points,teamId:userProfile.teamId,teamName:userProfile.teamName,teamLead:userProfile.teamLead,updatedAt:new Date().toISOString()};
  await setUserProfile(merged);
  const {updateProfile}=await import("firebase/auth");
  await updateProfile(account,{displayName:merged.displayName||merged.fullName||merged.name,photoURL:merged.photoURL||undefined});
  if(auth.currentUser?.uid!==account.uid)throw new Error("Session ended.");
  setUserProfileState(merged);return merged;
 };
 const refreshUserProfile=async()=>{
  const account=auth.currentUser;if(!account)return null;
  const profile=await loadProfile(account);
  if(auth.currentUser?.uid!==account.uid)return null;
  setUserProfileState(profile);return profile;
 };
 const role:UserRole=userProfile?.role||"citizen";
 return <AuthContext.Provider value={{user,userProfile,role,loading,isAuthenticated:!!user&&!!userProfile,login,signup,loginWithGoogle,logout,updateUserProfile,refreshUserProfile,authError,clearAuthError}}>{children}</AuthContext.Provider>;
};
export const useAuth=():AuthContextType=>{
 const context=useContext(AuthContext);if(!context)throw new Error("useAuth must be used within an AuthProvider");return context;
};
