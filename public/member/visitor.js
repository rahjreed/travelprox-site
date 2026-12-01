import {getApps,getApp,initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
const auth=getAuth(getApps().length?getApp():initializeApp({apiKey:'AIzaSyCX68pQOuiP6vzYlkZmzVONFPobDLo7W1U',authDomain:'travel-pro-x-dev.firebaseapp.com',projectId:'travel-pro-x-dev',appId:'1:52799505075:web:fb93763f6399285bcfe6c6'}));
export async function visitorHeaders(){await auth.authStateReady();return auth.currentUser?.emailVerified?{Authorization:'Bearer '+await auth.currentUser.getIdToken()}:{};}
