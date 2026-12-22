"use client";

import { useEffect, useState } from "react";
import { getApi } from "@/lib/api";
import { LinkPreview } from "./LinkPreview";
import type { BookmarkInput, ProjectInput } from "@/lib/api/types";

type Kind = "note" | "bookmark" | "project";
type Vault = { id: string; name: string };

export function QuickCapture() {
  const [open,setOpen]=useState(false);
  const [kind,setKind]=useState<Kind>("note");
  const [title,setTitle]=useState("");
  const [url,setUrl]=useState("");
  const [content,setContent]=useState("");
  const [vaults,setVaults]=useState<Vault[]>([]);
  const [vaultId,setVaultId]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");

  useEffect(()=>{
    function shortcut(event:KeyboardEvent){
      if(event.key!=="c"||event.metaKey||event.ctrlKey||event.altKey||(event.target as HTMLElement).closest("input, textarea, select, [role=dialog]")) return;
      event.preventDefault();setOpen(true);
    }
    const show=()=>setOpen(true);
    window.addEventListener("keydown",shortcut);
    window.addEventListener("quick-capture",show);
    return ()=>{window.removeEventListener("keydown",shortcut);window.removeEventListener("quick-capture",show);};
  },[]);

  useEffect(()=>{
    if(!open || kind!=="note") return;
    const controller=new AbortController();
    getApi().getVaults(controller.signal).then(items=>{
      setVaults(items);
      if(items.length) setVaultId(current=>current || items[0].id);
    }).catch(()=>setMessage("Could not load your vaults."));
    return ()=>controller.abort();
  },[open,kind]);

  function reset(){setTitle("");setUrl("");setContent("");setMessage("");setOpen(false);}
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");
    try{
      if(kind==="note"){
        if(!vaultId) throw new Error("Create a vault in Notes before capturing a note.");
        await getApi().createNote(vaultId,title.trim(),content);
      }else if(kind==="bookmark"){
        const input:BookmarkInput={title:title.trim(),url:url.trim(),description:content,visibility:"private"};
        await getApi().createBookmark(input);
      }else{
        const input:ProjectInput={title:title.trim(),url:url.trim(),description:content,visibility:"private"};
        await getApi().createProject(input);
      }
      setMessage("Saved to your private vault.");
      setTitle("");setUrl("");setContent("");
      window.setTimeout(()=>setOpen(false),850);
    }catch(error){
      setMessage(error instanceof Error ? error.message : "Could not save this item. Check the details and try again.");
    }finally{setBusy(false);}
  }

  return <>
    <button type="button" className="button" onClick={()=>{setOpen(true);setMessage("");}} aria-haspopup="dialog">＋ Quick capture <kbd>C</kbd></button>
    {open && <div onMouseDown={e=>{if(e.target===e.currentTarget) reset();}} className="scrim">
      <section role="dialog" aria-modal="true" aria-labelledby="quick-capture-title" className="dialog">
        <div className="dialog-head"><div><span className="project-kicker">Offorodo vault</span><h2 id="quick-capture-title">Capture something</h2></div><button type="button" className="button" onClick={reset} aria-label="Close">×</button></div>
        <div role="group" aria-label="Item type" className="inline-actions">
          {(["note","bookmark","project"] as Kind[]).map(value=><button type="button" key={value} onClick={()=>{setKind(value);setMessage("");}} className="button" aria-pressed={kind===value}>{value[0].toUpperCase()+value.slice(1)}</button>)}
        </div>
        <form onSubmit={save}>
          {kind!=="note" && <label className="field"><span>{kind==="project"?"Project URL":"Website URL"}</span><input className="input" type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://" required autoFocus/></label>}
          {kind!=="note" && <LinkPreview url={url} onMeta={(m,old)=>{setTitle(t=>!t||t===old?.title?m.title:t);setContent(c=>!c||c===old?.description?m.description:c);}}/>}
          <label className="field"><span>{kind==="project"?"Project name":"Title"}</span><input className="input" value={title} onChange={e=>setTitle(e.target.value)} required maxLength={200} autoFocus/></label>
          {kind==="note" && <label className="field"><span>Save in</span><select className="input" value={vaultId} onChange={e=>setVaultId(e.target.value)}><option value="">Choose a vault</option>{vaults.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
          <label className="field"><span>{kind==="note"?"Content":"Description (optional)"}</span><textarea className="input" rows={4} value={content} onChange={e=>setContent(e.target.value)} maxLength={kind==="note"?524288:2000}/></label>
          {message && <p role="status" className="muted">{message}</p>}
          <div className="dialog-actions"><button type="button" className="button" onClick={reset}>Cancel</button><button type="submit" className="button primary" disabled={busy||!title.trim()||(kind==="note"&&!vaultId)||(kind!=="note"&&!url.trim())}>{busy?"Saving…":"Save privately"}</button></div>
        </form>
      </section>
    </div>}
  </>;
}
