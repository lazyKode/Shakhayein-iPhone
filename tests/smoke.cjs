// Shakhayein iOS bundled UI smoke tests — prevent dead taps / invalid JS
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {JSDOM,VirtualConsole} = require('jsdom');
const html = fs.readFileSync('ios/Shakhayein/Resources/index.html','utf8');
const match = html.match(/<script>([\s\S]*?)<\/script>/i);
assert(match,'App must have a bundled inline script');
new vm.Script(match[1],{filename:'shakhayein-inline.js'});
console.log('✓ JavaScript syntax parses');
const errors=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push(e.message));
const dom = new JSDOM(html,{
  url:'https://shakhayein.test/',
  runScripts:'dangerously',
  pretendToBeVisual:true,
  virtualConsole:vc,
  beforeParse(win){
    win.scrollTo=()=>{};
    win.alert=()=>{};
    win.confirm=()=>true;
  }
});
const d=dom.window.document;
const click=selector=>{
  const target=d.querySelector(selector);
  assert(target,'Missing button '+selector);
  target.click();
};
const submitName=name=>{
  const form=d.querySelector('#memberForm');
  assert(form,'Form should open');
  form.querySelector('input[name="name"]').value=name;
  form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
};
const data=()=>JSON.parse(dom.window.localStorage.getItem('kinship-family-v1')||'[]');
assert.equal(d.querySelector('#personCount').textContent,'0');
click('#topAdd');
submitName('Test Person');
assert.equal(data().length,1,'Add person must save');
assert.equal(d.querySelector('#personCount').textContent,'1');
click('#closeModal');
click('[data-relation="father"]');
submitName('Father Example');
assert.equal(data().length,2);
assert(data().find(p=>p.name==='Test Person').parents.includes(data().find(p=>p.name==='Father Example').id),'Father must be linked');
click('#closeModal');
click('[data-relation="mother"]');
submitName('Mother Example');
assert.equal(data().length,3);
assert.equal(data().find(p=>p.name==='Test Person').parents.length,2,'Mother must be linked');
click('#closeModal');
click('[data-relation="brother"]');
submitName('Brother Example');
assert.equal(data().length,4);
assert.equal(data().find(p=>p.name==='Brother Example').parents.length,2,'Sibling must share parents');
click('#closeModal');
click('[data-view="tree"]');
assert(d.querySelector('#tree').classList.contains('active'),'Family tree tab must work');
assert.equal(d.querySelectorAll('.treeNode').length,4,'Four people must render');
const findNode = name => [...d.querySelectorAll('.treeNode')].find(n=>n.textContent.includes(name));
const y = name => {
  const n=findNode(name);
  assert(n,'Missing tree node: '+name);
  return parseFloat(n.style.top);
};
assert.equal(y('Father Example'),y('Mother Example'),'Parents must occupy the SAME generation');
assert(y('Father Example')<y('Test Person'),'Parents must appear ABOVE the child');
assert.equal(y('Brother Example'),y('Test Person'),'Siblings must remain on SAME generation');
click('[data-view="home"]');
click('[data-relation="mother"]');
submitName('Mother Replacement');
assert.equal(data().find(p=>p.name==='Test Person').parents.length,2,'Replacing mother must not add a third parent');
assert(data().find(p=>p.name==='Test Person').parents.includes(data().find(p=>p.name==='Mother Replacement').id),'New mother must be linked');
click('#closeModal');
click('[data-view="tree"]');
assert.equal(y('Mother Replacement'),y('Father Example'),'Replacement mother remains with father');
assert(y('Mother Replacement')<y('Test Person'),'Replacement mother stays above child');

click('.treeNode');
assert(d.querySelector('#modalWrap').classList.contains('open'),'Person card must be tappable');
click('#closeModal');
click('[data-view="history"]');
click('#newHistory');
assert(d.querySelector('#historyForm'),'Family Bahi entry must open');
d.querySelector('#historyForm input[name="title"]').value='Family milestone';
d.querySelector('#historyForm').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
assert.equal(JSON.parse(dom.window.localStorage.getItem('shakhayein-history-v2')).length,1);
click('[data-view="birthdays"]');
assert(d.querySelector('#birthdays').classList.contains('active'));
assert.equal(errors.length,0,'No runtime UI errors: '+errors.join('; '));
console.log('✓ Add, tap, navigate, relationships, tree, register, birthdays');
dom.window.close();
