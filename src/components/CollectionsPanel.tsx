"use client";

import { useEffect,useMemo,useState } from "react";
import { getApi } from "@/lib/api";
import type { Collection,CollectionDetail,LibraryItemType } from "@/lib/api/types";
import { Button,Field,Notice,Skeleton } from "./ui";

type Choice={type:LibraryItemType;id:string;title:string};
export function CollectionsPanel(){
  const [collections,setCollections]=useState<Collection[]>([]);
  const [selected,setSelected]=useState("");
  const [detail,setDetail]=useState<CollectionDetail|null>(null);
  const [choices,setChoices]=useState<Choice[]>([]);
  const [newTitle,setNewTitle]=useState("");
  const [newDescription,setNewDescription]=useState("");
  const [choice,setChoice]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{
    const controller=new AbortController();
    Promise.all([
      getApi().getCollections(controller.signal),
      getApi().getProjects(controller.signal),
      getApi().getBookmarks(controller.signal),
      getApi().getVaults(controller.signal)
    ]).then(async([groups,projects,bookmarks,vaults])=>{
      setCollections(groups);if(groups.length)setSelected(groups[0].id);
      const notes=await Promise.all(vaults.map(v=>getApi().getNotes(v.id,controller.signal)));
      setChoices([
        ...projects.map(x=>({type:"project" as const,id:x.id,title:x.title})),
        ...bookmarks.map(x=>({type:"bookmark" as const,id:x.id,title:x.title})),
        ...notes.flat().map(x=>({type:"note" as const,id:x.id,title:x.name.replace(/\.md$/i,"")}))
      ]);
    }).catch(()=>{if(!controller.signal.aborted)setError("Could not load your library items.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[]);

  useEffect(()=>{
    if(!selected){setDetail(null);return;}
    const controller=new AbortController();
    getApi().getCollection(selected,controller.signal).then(setDetail)
      .catch(()=>{if(!controller.signal.aborted)setError("Could not open this collection.");});
    return()=>controller.abort();
  },[selected]);

  const available=useMemo(()=>choices.filter(item=>!detail?.items.some(existing=>existing.item_type===item.type&&existing.item_id===item.id)),[choices,detail]);
  async function create(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");
    try{
      const item=await getApi().createCollection({title:newTitle.trim(),description:newDescription.trim()});
      setCollections(old=>[item,...old]);setSelected(item.id);setNewTitle("");setNewDescription("");
    }catch{setError("Could not create this collection.");}finally{setBusy(false);}
  }
  async function addItem(){
    if(!selected||!choice)return;
    const [type,id]=choice.split(":") as [LibraryItemType,string];
    setBusy(true);setError("");
    try{await getApi().addCollectionItem(selected,type,id);setDetail(await getApi().getCollection(selected));setChoice("");}
    catch{setError("Could not add this item. It may already belong to the collection.");}
    finally{setBusy(false);}
  }
  async function removeItem(type:LibraryItemType,id:string){
    if(!selected)return;setBusy(true);setError("");
    try{await getApi().removeCollectionItem(selected,type,id);setDetail(await getApi().getCollection(selected));}
    catch{setError("Could not remove this item.");}finally{setBusy(false);}
  }
  async function removeCollection(){
    if(!selected||!window.confirm("Move this collection to the trash?"))return;
    setBusy(true);setError("");
    try{await getApi().deleteCollection(selected);const rest=collections.filter(x=>x.id!==selected);setCollections(rest);setSelected(rest[0]?.id??"");}
    catch{setError("Could not delete this collection.");}finally{setBusy(false);}
  }
  if(loading)return <><h1>Collections</h1><Skeleton lines={5}/></>;
  return <section>
    <h1>Collections</h1>
    <p className="muted">Bring projects, notes and bookmarks together without duplicating them.</p>
    {error&&<div role="alert"><Notice>{error}</Notice></div>}
    <form className="card" onSubmit={create} style={{maxWidth:700,margin:"18px 0 24px"}}>
      <h2>New collection</h2>
      <Field id="collection-title" label="Name" value={newTitle} onChange={e=>setNewTitle(e.target.value)} required maxLength={160}/>
      <Field id="collection-description" label="Description" value={newDescription} onChange={e=>setNewDescription(e.target.value)}/>
      <Button primary type="submit" disabled={busy||!newTitle.trim()}>Create collection</Button>
    </form>
    {!collections.length?<p className="muted">Your library is ready for its first collection.</p>:<>
      <label className="field" style={{maxWidth:420}}><span>Choose collection</span><select className="input" value={selected} onChange={e=>setSelected(e.target.value)}>{collections.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
      {detail&&<section className="card" style={{maxWidth:900,marginTop:16}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center"}}><div><h2>{detail.title}</h2><p className="muted">{detail.description||"A collection from your private library."}</p></div><Button onClick={()=>void removeCollection()} disabled={busy}>Delete collection</Button></div>
        <div style={{display:"flex",gap:8,alignItems:"end",flexWrap:"wrap",margin:"20px 0"}}>
          <label className="field" style={{flex:"1 1 260px"}}><span>Add an existing item</span><select className="input" value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Choose an item</option>{available.map(x=><option key={x.type+":"+x.id} value={x.type+":"+x.id}>{x.title} · {x.type}</option>)}</select></label>
          <Button primary disabled={busy||!choice} onClick={()=>void addItem()}>Add to collection</Button>
        </div>
        {detail.items.length?detail.items.map(item=><div key={item.item_type+":"+item.item_id} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"12px 0",borderTop:"1px solid var(--border, #ddd)"}}><div><strong>{item.item_title}</strong><p className="muted" style={{fontSize:12}}>{item.item_type}</p></div><Button disabled={busy} onClick={()=>void removeItem(item.item_type,item.item_id)}>Remove</Button></div>):<p className="muted">This collection is empty. Add projects, notes or bookmarks above.</p>}
      </section>}
    </>}
  </section>;
}
