import React,{useState} from "react";

// Decorative, since the player's visible name is the accessible label.
// A different URL remounts the attempt; an error never substitutes another identity.
function ImageAttempt({asset,fallback,onLoad,onError}) {
  const [failed,setFailed]=useState(false);
  return failed ? fallback : <img src={asset.src} width={asset.width} height={asset.height} alt="" loading="lazy" decoding="async" onLoad={onLoad} onError={()=>{setFailed(true);onError?.();}}/>;
}
export default function FamilyIdentityImage({asset,className,fallback=null,onLoad,onError}) {
  return <span className={className} aria-hidden="true">{asset ? <ImageAttempt key={asset.src} asset={asset} fallback={fallback} onLoad={onLoad} onError={onError}/> : fallback}</span>;
}
