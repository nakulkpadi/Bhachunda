/* jsdom's live HTMLCollection is very slow to iterate on a 3 MB document. Tests use a plain
 * tree walk with the same document order; the app code under test is unchanged. */
module.exports=w=>{function find(_,name){const out=[];let n=this.firstElementChild;while(n){if(name==='*'||n.localName===name)out.push(n);
  let next=n.firstElementChild;while(!next&&n&&n!==this){next=n.nextElementSibling;if(!next)n=n.parentNode;}n=n===this?null:next;}return out;}
 w.Element.prototype.getElementsByTagNameNS=find;w.Document.prototype.getElementsByTagNameNS=find;};
