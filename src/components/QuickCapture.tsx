"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { saveToReading } from "@/lib/saveToReading";
import { ApiError, getApi } from "@/lib/api";
import { offlineStore } from "@/lib/offline/store";
import { saveOfflineNote } from "@/lib/offline/sync";
import { toast } from "./toast";
import { LinkPreview } from "./LinkPreview";
import { Modal } from "./library";
import { useAccess } from "./Access";
import type { BookmarkInput, ProjectInput } from "@/lib/api/types";

type Kind = "note" | "bookmark" | "project" | "collection" | "reading";
type Vault = { id: string; name: string };

export function QuickCapture() {
  const router=useRouter();
  const {guest,can}=useAccess();
  const kinds=(["note","bookmark","project","collection","reading"] as Kind[]).filter(k=>can(k==="reading"?"reading":`${k}s`));
  const [open,setOpen]=useState(false);
  // A shortcut that names a type gets just that form, without the type switcher.
  const [fixed,setFixed]=useState(false);
  const [kind,setKind]=useState<Kind>("note");
  const [title,setTitle]=useState("");
  const [url,setUrl]=useState("");
  const [content,setContent]=useState("");
  const [vaults,setVaults]=useState<Vault[]>([]);
  const [vaultId,setVaultId]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");

  useEffect(()=>{
    const show=(e:Event)=>{const wanted=(e as CustomEvent<Kind|null>).detail;if(!kinds.length||(wanted&&!kinds.includes(wanted)))return;if(wanted)setKind(wanted);else setKind(k=>kinds.includes(k)?k:kinds[0]);setFixed(!!wanted);setMessage("");setOpen(true);};
    window.addEventListener("quick-capture",show);
    return ()=>{window.removeEventListener("quick-capture",show);};
  },[can]);

  useEffect(()=>{
    if(!open || kind!=="note") return;
    const controller=new AbortController();
    getApi().getVaults(controller.signal).catch(async error=>{
      if(guest) throw error;
      const cached=await offlineStore.getVaults();
      if(!cached.length) throw error;
      return cached;
    }).then(items=>{
      setVaults(items);
      if(items.length) setVaultId(current=>current || items[0].id);
    }).catch(()=>setMessage("Could not load your vaults."));
    return ()=>controller.abort();
  },[open,kind,guest]);

  function reset(){setTitle("");setUrl("");setContent("");setMessage("");setOpen(false);}
  async function save(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setMessage("");
    try{
      if(kind==="note"){
        if(!vaultId) throw new Error("Create a vault in Notes before capturing a note.");
        try{await getApi().createNote(vaultId,title.trim(),content);}
        catch(error){
          if(guest || !(error instanceof ApiError && error.kind==="network")) throw error;
          // Offline: keep it on the device and send it on reconnecting.
          await saveOfflineNote({id:crypto.randomUUID(),vault_id:vaultId,name:`${title.trim()}.md`,content,updated_at:new Date().toISOString()});
          reset();toast("Saved on this device. It will sync when you are online.");return;
        }
      }else if(kind==="bookmark"){
        const input:BookmarkInput={title:title.trim(),url:url.trim(),description:content,visibility:"private"};
        await getApi().createBookmark(input);
      }else if(kind==="collection"){
        await getApi().createCollection({title:title.trim(),description:content.trim()});
      }else if(kind==="reading"){
        const id=await saveToReading(url.trim());
        reset();router.push(`/read/${id}`);return;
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
    {kinds.length>0 && <button type="button" className="button" onClick={()=>window.dispatchEvent(new Event("quick-capture"))} aria-haspopup="dialog">＋ Quick capture</button>}
    {open && <Modal title={`New ${kind}`} onClose={reset}>
        {!fixed && <div role="group" aria-label="Item type" className="inline-actions">
          {kinds.map(value=><button type="button" key={value} onClick={()=>{setKind(value);setMessage("");}} className="button" aria-pressed={kind===value}>{value[0].toUpperCase()+value.slice(1)}</button>)}
        </div>}
        <form onSubmit={save}>
          {(kind==="bookmark"||kind==="project"||kind==="reading") && <label className="field"><span>{kind==="project"?"Project URL":kind==="reading"?"Article link":"Website URL"}</span><input className="input" type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://" required autoFocus/></label>}
          {(kind==="bookmark"||kind==="project") && <LinkPreview url={url} onMeta={(m,old)=>{setTitle(t=>!t||t===old?.title?m.title:t);setContent(c=>!c||c===old?.description?m.description:c);}}/>}
          {kind!=="reading" && <label className="field"><span>{kind==="project"?"Project name":"Title"}</span><input className="input" value={title} onChange={e=>setTitle(e.target.value)} required maxLength={200} autoFocus={kind==="note"||kind==="collection"}/></label>}
          {kind==="note" && vaults.length!==1 && <label className="field"><span>Save in</span><select className="input" value={vaultId} onChange={e=>setVaultId(e.target.value)}><option value="">Choose a vault</option>{vaults.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label>}
          {kind!=="reading" && <label className="field"><span>{kind==="note"?"Content":"Description (optional)"}</span><textarea className="input" rows={4} value={content} onChange={e=>setContent(e.target.value)} maxLength={kind==="note"?524288:2000}/></label>}
          {message && <p role="status" className="muted">{message}</p>}
          <div className="dialog-actions"><button type="button" className="button" onClick={reset}>Cancel</button><button type="submit" className="button primary" disabled={busy||(kind!=="reading"&&!title.trim())||(kind==="note"&&!vaultId)||((kind==="bookmark"||kind==="project"||kind==="reading")&&!url.trim())}>{busy?"Saving…":kind==="reading"?"Save and read":"Save privately"}</button></div>
        </form>
    </Modal>}
  </>;
}
