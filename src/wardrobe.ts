// Design references and the mapping of each style are documented in WARDROBE.md.
// The numbers describe original game palettes, panel cuts and garment volumes.
type Cut='yoke'|'parka'|'race'|'quilt'|'shell'|'anorak'
function jacket(base:number, panel:number, accent:number, cut:Cut, width:number, pack=false){
  return {base,panel,accent,cut,width,pack}
}
export const jackets=[
  jacket(0xffae12,0x292d41,0xffedce,'yoke',1.05,true),  // Garibaldi
  jacket(0x078ce9,0x113460,0xd3f2ff,'race',.98,true),   // Alpha
  jacket(0xf2214c,0x451c35,0xffd4ba,'shell',1),         // Storm Shift
  jacket(0x16cfb4,0x17313c,0xf1f3db,'anorak',1.04),     // SnowDrifter
  jacket(0x8e54f6,0x371955,0xe8d7ff,'yoke',1.07),       // Cyclic
  jacket(0xd7ed28,0x1f3149,0x99a6a8,'race',.93),       // Rush
  jacket(0xff5317,0x143645,0xe7f1f3,'parka',1.09),      // Sogn
  jacket(0xf5dfc6,0x815f53,0x303039,'quilt',1.08),      // Insulated Snowfarer
  jacket(0x015a5f,0x112633,0x7ccf84,'shell',1.03,true), // Sabre
  jacket(0xff7f93,0x692f60,0xffded3,'quilt',1.02),      // Insulated Storm Shift
  jacket(0x20273a,0x506477,0xfab00f,'parka',1.05),      // Juniper
  jacket(0x36bce8,0x265660,0xd0ff74,'shell',1.05,true), // Hover
  jacket(0xffd739,0x314585,0xff9035,'race',.95),       // Sidewinder
  jacket(0x84a656,0x3c554c,0xf6dd72,'parka',1.09),     // Powder Town
  jacket(0xb22753,0x422638,0xf05f26,'yoke',1.03,true), // Untracked
  jacket(0x4772ac,0x223145,0xe0e6be,'quilt',1.04),     // Macai
  jacket(0xeff4f6,0x1d2c37,0xe93236,'race',.93),       // Swift Team
  jacket(0xee711d,0x602738,0xffd391,'anorak',1.1),     // Acamar
]
type Leg='shell'|'bib'|'cargo'|'reinforced'|'race'
function trousers(base:number,trim:number,cut:Leg,width:number){return {base,trim,cut,width}}
export const pants=[
  trousers(0x242e42,0x131c2f,'reinforced',.97),  // Legendary
  trousers(0x1d3849,0x0f2431,'bib',1.06),        // Legendary Bib
  trousers(0x392739,0x241a2d,'shell',1.05),      // Storm Shift
  trousers(0x637161,0x323a38,'cargo',1.1),      // Sogn Cargo
  trousers(0x463258,0x231337,'bib',1.08),        // Cyclic Bib
  trousers(0x212737,0x363c48,'race',.91),       // Sabre
  trousers(0xde7143,0x993e33,'shell',1.03),      // Insulated Powder Town
  trousers(0xbfa587,0x675653,'cargo',1.09),      // Sogn Bib Cargo
  trousers(0x166372,0x162a36,'bib',1.02),        // Rush Bib
  trousers(0x996372,0x533a4a,'bib',1.01),        // Powder Town Bibs
  trousers(0xe8a91f,0x7a4923,'cargo',1.13),      // Cyclic
  trousers(0x246cbd,0x192d4a,'reinforced',.99),  // Untracked
  trousers(0x2d4369,0x1d2d41,'shell',1.08),      // Strato
  trousers(0x315151,0x1a3033,'bib',1.06),         // SnowDrifter
  trousers(0x727687,0x383847,'bib',1.04),         // Freebird
  trousers(0x18344f,0x101820,'race',.94),         // Alpha
  trousers(0x9eadaf,0x5c656e,'reinforced',1.12),  // Insulated Snowfarer
  trousers(0x201f22,0x0a111f,'bib',1.03),         // Sabre Bib
]
export const helmets=[0x162134,0xeaf4ff,0x37354a,0xff6534,0xb4bfcb,0x193b44,0xd2b397,0x73445e]
const boxerColors=[0x008997,0xed2853,0x225bc8]
export function makeKit(seed:number, jacketIndex?:number,turtle?:boolean){
  // Independent appearance entropy, so outfits don't change skiing trajectories.
  let bits=(seed|0)>>>0
  bits=Math.imul(bits^(bits>>>16),0x7feb352d)
  bits=Math.imul(bits^(bits>>>15),0x846ca68b)
  bits=(bits^(bits>>>16))>>>0
  const jacketId=jacketIndex??(bits%jackets.length)
  const pantId=(bits>>>8)%pants.length
  const helmetId=(bits>>>16)%helmets.length
  const build=(bits>>>20)%8
  const pad=Number(turtle??Boolean(bits>>>31))
  return jacketId+jackets.length*(pantId+pants.length*(helmetId+helmets.length*(build+8*pad)))
}
export function outfit(kit:number){
  const jacketId=kit%jackets.length
  kit=Math.floor(kit/jackets.length)
  const pantId=kit%pants.length
  kit=Math.floor(kit/pants.length)
  const helmetId=kit%helmets.length
  const build=Math.floor(kit/helmets.length)%8
  return {
    jacketId,pantId,helmetId,jacket:jackets[jacketId],pants:pants[pantId],helmet:helmets[helmetId],
    boxers:boxerColors[jacketId%boxerColors.length],
    rise:(build-3.5)*.021,frame:.92+((build*3)%8)*.02,pads:kit>=helmets.length*8,
  }
}
