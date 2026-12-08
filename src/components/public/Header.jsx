import React, {useState} from 'react';
import {Menu, Plane} from 'lucide-react';

export default function Header(){
  const [isOpen,setIsOpen]=useState(false);
  const closeMenu=()=>setIsOpen(false);

  return <nav aria-label="Main navigation" className="fixed top-0 left-0 w-full z-[100] px-4 md:px-6 py-5 pointer-events-none">
    <div className="max-w-7xl mx-auto flex items-center justify-between bg-white/95 backdrop-blur-xl border border-slate-200 rounded-[24px] px-5 sm:px-8 py-4 shadow-2xl pointer-events-auto">
      <a href="#home" onClick={closeMenu} className="flex items-center gap-3 font-black text-xl uppercase tracking-tighter text-slate-950">
        <Plane aria-hidden="true" className="w-6 h-6 text-amber-500"/><span>TRAVELPRO<span className="text-amber-500 italic">X</span></span>
      </a>
      <div className="hidden md:flex items-center gap-6">
        <a href="#home" className="text-xs font-black uppercase tracking-widest text-slate-700">Home</a>
        <a href="#pricing" className="text-xs font-black uppercase tracking-widest text-slate-700">Memberships</a>
        <a href="/blog/" className="text-xs font-black uppercase tracking-widest text-slate-700">Blog</a>
        <a href="/login/" className="rounded-xl bg-amber-400 px-5 py-3 text-xs font-black uppercase tracking-widest text-slate-950">Member Login</a>
      </div>
      <button type="button" className="md:hidden text-slate-950" aria-label="Toggle menu" aria-expanded={isOpen} aria-controls="mobile-navigation" onClick={()=>setIsOpen(open=>!open)}><Menu aria-hidden="true"/></button>
      <div id="mobile-navigation" className={isOpen?'absolute top-[78px] left-4 right-4 rounded-2xl bg-white p-5 shadow-xl flex flex-col gap-4 md:hidden':'hidden'}>
        <a href="#home" onClick={closeMenu} className="font-bold">Home</a>
        <a href="#pricing" onClick={closeMenu} className="font-bold">Memberships</a>
        <a href="/blog/" onClick={closeMenu} className="font-bold">Blog</a>
        <a href="/login/" onClick={closeMenu} className="font-bold">Member Login</a>
      </div>
    </div>
  </nav>;
}
