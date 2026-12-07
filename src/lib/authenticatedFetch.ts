import { auth } from "./firebase";
export async function authenticatedFetch(input:string,init:RequestInit={}):Promise<Response>{
 const user=auth.currentUser;if(!user)throw new Error("Sign in required.");
 if(!input.startsWith("/api/"))throw new Error("Authenticated requests must target the local API.");
 const headers=new Headers(init.headers);headers.set("Authorization","Bearer "+await user.getIdToken());
 return fetch(input,{...init,headers});
}
