import {useEffect,useState} from "react";
import axios from "axios";
export const apiRoot=(import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/,"").replace(/\/api$/,"")+"/api";
export const auth=()=>({headers:{Authorization:"Bearer "+(sessionStorage.getItem("token")||localStorage.getItem("token")||"")}});
export const money=n=>Number(n||0).toLocaleString("en-IN",{style:"currency",currency:"INR"});
export const button="rounded-lg border border-purple-700 px-3 py-2 text-xs text-purple-700 hover:bg-purple-50 disabled:opacity-40";
export const input="min-w-0 w-full rounded-lg border border-gray-200 bg-white p-2.5 text-sm";

export function useRecord(path,key) {
  const [state,setState]=useState({});
  const [version,reload]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    axios.get(apiRoot+path,{...auth(),signal:controller.signal}).then(({data})=>{
      if(!controller.signal.aborted) setState({path,record:data[key],version});
    }).catch(err=>{ if(!controller.signal.aborted) setState({path,error:err.response?.data?.message || "Could not load record",version}); });
    return ()=>controller.abort();
  },[key,path,version]);
  return {record:state.path===path && state.version===version?state.record:null,error:state.error,
    reload:()=>reload(n=>n+1),update:patch=>setState(prev=>prev.path===path?{...prev,record:{...prev.record,...patch}}:prev)};
}
