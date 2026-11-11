// Shakhayein interactive family tree regression suite
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM, VirtualConsole } = require('jsdom');
const html = fs.readFileSync('ios/Shakhayein/Resources/index.html', 'utf8');
const embedded = html.match(/<script>([\s\S]*?)<\/script>/i);
assert(embedded,'Bundled family tree JavaScript is missing');
new vm.Script(embedded[1],{filename:'shakhayein-inline.js'});
const errors=[],alerts=[];
const makeWindow=(before)=>new JSDOM(html,{
 url:'https://shakhayein.test/',
 runScripts:'dangerously',pretendToBeVisual:true,
 virtualConsole:(()=>{const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));return vc})(),
 beforeParse(win){win.scrollTo=()=>{};win.alert=x=>alerts.push(x);win.confirm=()=>true;if(before)before(win)}
});
const dom=makeWindow(), d=dom.window.document, Event=dom.window.Event;
const data=()=>JSON.parse(dom.window.localStorage.getItem('kinship-family-v1')||'[]');
const click=(selector,root=d)=>{const el=root.querySelector(selector);assert(el,'Missing: '+selector);el.click();return el};
const submit=(name,birth)=>{
 const form=clickless('#memberForm');
 form.querySelector('[name=name]').value=name;
 if(birth!=null)form.querySelector('[name=birth]').value=birth;
 form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
};
const clickless=s=>{const e=d.querySelector(s);assert(e,'Missing: '+s);return e};
const member=name=>{const p=data().find(p=>p.name===name);assert(p,'Member not found: '+name);return p};
const node=name=>{const p=member(name);return clickless('.treeNode[data-open="'+p.id+'"]')};
const positions=name=>{const n=node(name);return {x:parseFloat(n.style.left),y:parseFloat(n.style.top)}};
const openMember=name=>node(name).click();
assert(d.querySelector('#tree').classList.contains('active'),'App MUST open directly on the tree');
assert(d.querySelector('#tree').classList.contains('overview-mode'),'Family overview is default on first launch');
assert.equal(d.querySelector('#modeOverview').getAttribute('aria-pressed'),'true');
assert(d.querySelector('#overviewViewport .overviewEmpty'),'First launch welcomes the family without requiring chart zoom');
click('#modeChart');
assert(d.querySelector('#tree').classList.contains('chart-mode'),'Full chart view can be opened');
click('#modeOverview');
assert(d.querySelector('#tree').classList.contains('overview-mode'),'Family overview can be restored');
assert(!d.body.classList.contains('menu-open'),'Menu must initially be closed');
assert.equal(d.querySelectorAll('.treeNode').length,0,'Empty family shows start screen');
assert(d.querySelector('[data-start-tree]'),'Tree must offer a first-person action');
assert(d.querySelector('#zoomDownFloat')&&d.querySelector('#zoomUpFloat')&&d.querySelector('#zoomFitFloat'),'Persistent zoom controls required');
assert(d.querySelector('#treePan'),'Scaled scroll area exists');
assert(d.querySelector('#appChrome'),'The app should have a dedicated top toolbar');
assert(d.querySelector('#appChrome #menuToggle'),'Menu must sit inside top toolbar');
assert(html.includes('top:var(--chrome-height)'),'Tree viewport must reserve header space');
assert(d.querySelectorAll('.splashTree .splashRoot').length>=5,'Splash should have growing roots');
assert(d.querySelector('#appSplash')&&d.querySelector('#skipSplash'),'Splash should include Skip');
click('#skipSplash');
assert(d.querySelector('#appSplash').classList.contains('hidden'),'Skip hides splash');
click('#menuToggle');
const effects=d.querySelector('#visualEffects');
assert(effects,'Visual effects switch is present');
effects.checked=false;
effects.dispatchEvent(new Event('change',{bubbles:true}));
assert(d.body.classList.contains('no-effects'),'Effects switch disables effects');
assert.equal(dom.window.localStorage.getItem('shakhayein-visual-effects'),'off');
click('#replaySplash');
assert(d.querySelector('#appSplash').classList.contains('hidden'),'Splash skipped with effects disabled');
click('#menuToggle');
effects.checked=true;
effects.dispatchEvent(new Event('change',{bubbles:true}));
assert(d.body.classList.contains('visual-effects'),'Effects can be enabled again');
click('#replaySplash');
assert(!d.querySelector('#appSplash').classList.contains('hidden'),'Replay starts splash');
click('#skipSplash');
assert(d.querySelector('#appSplash').classList.contains('hidden'),'Replay can be skipped');
console.log('✓ Top header, growing roots splash, skip and effects opt-out');

click('#menuToggle');
assert(d.body.classList.contains('menu-open'),'Menu button opens all options');
const animate=d.querySelector('#menuAnimations');
assert(animate.checked,'Menu animation is enabled initially');
animate.checked=false;animate.dispatchEvent(new Event('change',{bubbles:true}));
assert(d.body.classList.contains('no-animations'),'Disable menu motion');
animate.checked=true;animate.dispatchEvent(new Event('change',{bubbles:true}));
assert(!d.body.classList.contains('no-animations'),'Re-enable menu motion');
assert.equal(d.querySelector('#menuToggle').getAttribute('aria-expanded'),'true');
click('#menuToggle');
assert(!d.body.classList.contains('menu-open'),'Second tap closes menu');
assert(d.querySelector('#tree').classList.contains('active'),'Closing menu shows tree');
click('#menuToggle');
click('#menuAdd');
assert(!d.body.classList.contains('menu-open'));
submit('Test Person');
assert.equal(data().length,1);
assert.equal(member('Test Person').birth,'','Unknown birth date must be allowed');
assert(d.querySelector('#overviewViewport .forestPerson'),'Person should appear on the horizontal forest after saving');
assert(d.querySelector('.forestPerson[data-open="'+member('Test Person').id+'"]'),'Forest cards link to the correct person');
click('[data-relative="father"]');
submit('Father Example','15021956');
assert.equal(member('Father Example').birth,'1956-02-15','Typed date normalized to ISO');
assert(member('Test Person').parents.includes(member('Father Example').id));
click('#closeModal');
openMember('Test Person');
click('[data-relative="mother"]');
submit('Mother Example','1958-03-21');
assert.equal(member('Mother Example').birth,'1958-03-21');
assert.equal(member('Test Person').parents.length,2);
click('#closeModal');
openMember('Test Person');
click('[data-relative="brother"]');
submit('Brother Example');
assert.equal(member('Brother Example').parents.length,2,'Brother shares two parents');
click('#closeModal');
const father=positions('Father Example'),mother=positions('Mother Example'),me=positions('Test Person'),brother=positions('Brother Example');
assert.equal(father.y,mother.y,'Parents share a generation');
assert(father.y<me.y,'Parents are above child');
assert.equal(me.y,brother.y,'Siblings share a generation');
assert(d.querySelector('#overviewViewport .forestGeneration')&&d.querySelector('#overviewViewport .forestHouseGen'),'Ancestor and household generations must be labeled');
assert(d.querySelector('#overviewViewport .forestTreeTop'),'Separate ancestral trees must have names');
assert(d.querySelector('#overviewViewport .forestDescendant'),'Ancestry links to the shared household without crossing the other family tree');
assert(d.querySelector('#treeWorld svg path'),'Tree has visible connecting branches');
const zoomBefore=parseInt(d.querySelector('#zoomLevel').textContent,10);
click('#zoomUpFloat');
assert(parseInt(d.querySelector('#zoomLevel').textContent,10)>zoomBefore,'Zoom in should increase scale');
click('#zoomDownFloat');click('#zoomFitFloat');
assert(d.querySelector('#treePan').style.width.includes('px'),'Scroll area width changes with scale');
openMember('Father Example');
assert(node('Father Example').classList.contains('selected'),'Selected member highlight visible');
click('#closeModal');
const generation=d.querySelector('.chartGenerationLabel');
assert(generation,'Generation label is rendered and clickable');
generation.click();
assert(d.querySelector('#generationForm'),'Generation title editor should open');
d.querySelector('#generationForm input[name=name]').value='Founding Generation';
d.querySelector('#generationForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
assert(d.querySelector('.chartGenerationLabel').textContent.includes('Founding Generation'),'Custom generation label displayed');
click('#menuToggle');
d.querySelector('#menuSearch').value='Founding Generation';
d.querySelector('#menuSearch').dispatchEvent(new Event('input',{bubbles:true}));
assert(d.querySelectorAll('#menuResults [data-jump]').length>=2,'Generation label must find members');
click('#menuToggle');
console.log('✓ Zoom/fit, selected highlight, generation editing and text search');
console.log('✓ Default full-screen tree, tappable menu, parent/sibling links, unknown DOB, typed dates');

openMember('Father Example');
click('[data-relative="spouse"]');
submit('New Partner');
click('#closeModal');
const partner=positions('New Partner');
assert.equal(partner.y,positions('Father Example').y,'Spouse must share generation');
assert.equal(Math.abs(partner.x-positions('Father Example').x),208,'Spouses must occupy adjacent cards in the same generation');

openMember('Father Example');
click('[data-children]');
const form=clickless('#childrenForm');
form.querySelector('[name=total]').value='6';
form.querySelector('[name=other]').value=member('New Partner').id;
form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
let children=data().filter(p=>p.parents.includes(member('Father Example').id));
assert.equal(children.length,6,'Six children total, not six additional');
assert.equal(children.filter(p=>p.name.startsWith('Child ')).length,4,'Only four placeholders created');
assert(children.filter(p=>p.name.startsWith('Child ')).every(p=>p.parents.includes(member('New Partner').id)));
assert(d.querySelectorAll('.treeNode').length>=9);
assert(d.querySelector('#treeWorld svg path'),'Parent joint is drawn');
// Six-child generation is HORIZONTAL, not wrapped into extra rows.
const newKids=children.filter(p=>p.name.startsWith('Child '));
const kidY=newKids.map(p=>{
  const wrapper=d.querySelector('.forestPosition:has(.forestPerson[data-open="'+p.id+'"])');
  assert(wrapper,'Generated child must have a position in an ancestral tree');
  return parseFloat(wrapper.style.top);
});
assert(kidY.every(y=>y===kidY[0]),'Every added child in the same generation occupies exactly one horizontal row');
const kidX=newKids.map(p=>parseFloat(d.querySelector('.forestPosition:has(.forestPerson[data-open="'+p.id+'"])').style.left));
assert.equal(new Set(kidX).size,newKids.length,'Every child gets a distinct horizontal position');
const kidChartY=newKids.map(p=>parseFloat(d.querySelector('.treeNode[data-open="'+p.id+'"]').style.top));
assert(kidChartY.every(y=>y===kidChartY[0]),'Full Chart also keeps every child on the same horizontal generation');
assert(parseFloat(d.querySelector('.forestTree.forest-origin').style.width)>390,'Wide generation extends horizontally beyond phone width instead of wrapping');
console.log('✓ Couple adjacency, two-parent children and bulk generation');
openMember('Father Example');
click('[data-relative="brother"]');
submit('Uncle Example');
click('#closeModal');
assert.equal(positions('Uncle Example').y,positions('Father Example').y,'Uncle shares the same generation as father');
click('#menuToggle');
click('#menuClosest');
assert(d.querySelector('#closestSearch'),'Closest-relative wizard opens');
d.querySelector('#closestSearch').value='Uncle';
d.querySelector('#closestSearch').dispatchEvent(new Event('input',{bubbles:true}));
click('[data-pick-closest]');
d.querySelector('#closestRelation').value='son';
click('#closestContinue');
submit('Cousin Example','22/05/1993');
assert(member('Cousin Example').parents.includes(member('Uncle Example').id),'Distant relative attaches to selected uncle');
click('[data-rel-view]');
assert(!d.querySelector('#relationBanner').hidden,'Relationship-only banner visible');
assert(d.querySelector('#tree').classList.contains('chart-mode'),'Relationship path switches to full lineage chart');
assert(d.querySelector('#relationBanner').textContent.includes('father'),'Route must explain paternal relationship');
const restrictedCount=d.querySelectorAll('.treeNode').length;
assert(restrictedCount<data().length,'Relationship view hides unrelated people');
click('[data-full-tree]');
assert(d.querySelector('#relationBanner').hidden,'Back returns to full tree');
assert(d.querySelector('#tree').classList.contains('overview-mode'),'Back restores original Family layout');
assert(d.querySelectorAll('.treeNode').length>restrictedCount);
console.log('✓ Closest-relative wizard and relationship-only tree');

click('#menuToggle');click('#menuPaste');
assert(d.querySelector('#pastedDescription'),'Paste wizard opens');
d.querySelector('#pastedDescription').value='Name: Rohan Example\nDOB: 15041995\nRelationship: son of Uncle Example';
click('#analyzePasted');
assert(d.querySelector('#pasteForm'),'Parsed preview opens');
assert.equal(d.querySelector('#pasteForm input[name=name]').value,'Rohan Example');
assert.equal(d.querySelector('#pasteForm select[name=anchor]').value,member('Uncle Example').id);
assert.equal(d.querySelector('#pasteForm select[name=relationship]').value,'son');
d.querySelector('#pasteForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
assert(member('Rohan Example').parents.includes(member('Uncle Example').id));
assert.equal(member('Rohan Example').birth,'1995-04-15');
click('#closeModal');
console.log('✓ Pasted family data parses and links correct relative');


openMember('Child 3');
click('[data-edit]');
const edit=clickless('#memberForm');
edit.querySelector('[name=name]').value='Elder Ancestor';
edit.querySelector('[name=birth]').value='31101900';
edit.querySelector('#lifeStatus').value='departed';
edit.querySelector('#lifeStatus').dispatchEvent(new Event('change',{bubbles:true}));
assert.notEqual(edit.querySelector('#deathBox').style.display,'none');
edit.querySelector('[name=death]').value='02/11/1990';
edit.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
assert.equal(member('Elder Ancestor').birth,'1900-10-31');
assert.equal(member('Elder Ancestor').death,'1990-11-02');
assert.equal(member('Elder Ancestor').deceased,true);
assert(node('Elder Ancestor').textContent.includes('Soul departed'));
assert(node('Elder Ancestor').textContent.includes('31/10/1900'));
assert(node('Test Person').textContent.includes('Living'));
click('#closeModal');
console.log('✓ Deceased labels and actual lifespan, optional unknown dates');

click('#menuToggle');
const search=clickless('#menuSearch');
search.value='Elder Anc';
search.dispatchEvent(new Event('input',{bubbles:true}));
assert(clickless('[data-jump]').textContent.includes('Elder Ancestor'),'Menu search must find a person');
click('#menuToggle'); // should hide menu and return to the full-screen tree
assert(!d.body.classList.contains('menu-open'));
assert(d.querySelector('#tree').classList.contains('active'));

click('#menuToggle');
click('[data-view="history"]');
click('#newHistory');
const hist=clickless('#historyForm');hist.querySelector('[name=title]').value='Family remembered';
hist.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
assert.equal(JSON.parse(dom.window.localStorage.getItem('shakhayein-history-v2')).length,1);
click('#menuToggle');click('[data-view="tree"]');
openMember('Elder Ancestor');
click('[data-delete]');
assert(d.querySelector('#modalTitle').textContent.startsWith('Delete Elder Ancestor'),'Single-member delete confirmation appears');
click('#cancelDeleteMember');
assert(data().some(p=>p.name==='Elder Ancestor'),'Cancel must preserve member');
click('[data-delete]');
click('#confirmDeleteMember');
assert(!data().some(p=>p.name==='Elder Ancestor'),'Single-member deletion must work');
assert(data().length>0,'Single delete must preserve other relatives');
console.log('✓ Search, family Bahi, single-person deletion');
click('#menuToggle');
click('#deleteMemberFromMenu');
assert(d.querySelector('#modalTitle').textContent.includes('Delete a family member'));
clickless('#pickMemberToDelete').value=member('Brother Example').id;
click('#proceedDeleteMember');
assert(d.querySelector('#modalTitle').textContent.includes('Delete Brother Example'));
click('#cancelDeleteMember');
assert(member('Brother Example'),'Cancel via menu keeps the person');
click('#closeModal');
click('#menuToggle');
click('#deleteMemberFromMenu');
clickless('#pickMemberToDelete').value=member('Brother Example').id;
click('#proceedDeleteMember');
click('#confirmDeleteMember');
assert(!data().some(p=>p.name==='Brother Example'),'Direct menu deletion works');

click('#menuToggle');
click('#deleteFamilyBtn');
assert(d.querySelector('#modalTitle').textContent.includes('Delete entire family'));
assert(clickless('#confirmDeleteAll').disabled,'Entire-family delete gated on typing DELETE');
clickless('#deletePhrase').value='delete';
clickless('#deletePhrase').dispatchEvent(new Event('input',{bubbles:true}));
assert(clickless('#confirmDeleteAll').disabled,'Incorrect phrase must not unlock delete');
clickless('#deletePhrase').value='DELETE';
clickless('#deletePhrase').dispatchEvent(new Event('input',{bubbles:true}));
assert(!clickless('#confirmDeleteAll').disabled);
click('#confirmDeleteAll');
assert.equal(data().length,0,'Whole family deleted');
assert.equal(JSON.parse(dom.window.localStorage.getItem('shakhayein-history-v2')||'[]').length,0,'Family Bahi erased');
assert(d.querySelector('#tree').classList.contains('active'),'Reset goes back to tree');
assert(d.querySelector('[data-start-tree]'),'After delete, user can start again');
assert.equal(errors.length,0,'JS runtime errors: '+errors.join('; '));
console.log('✓ Typed DELETE safeguard, all data reset, start-again screen');

dom.window.close();

// Popup only when opening the app with a living birthday in the next seven days
const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
const birth='1980-'+String(tomorrow.getMonth()+1).padStart(2,'0')+'-'+String(tomorrow.getDate()).padStart(2,'0');
const popupDom=makeWindow(win=>{
 win.localStorage.setItem('kinship-family-v1',JSON.stringify([
 {id:'living1',name:'Birthday Tomorrow',birth,parents:[],spouses:[]},
 {id:'dead1',name:'Departed Relative',birth,parents:[],spouses:[],deceased:true}
 ]));
});
setTimeout(()=>{
 try{
 const popup=popupDom.window.document;
 assert(popup.querySelector('#tree').classList.contains('active'),'Existing family opens on tree');
 assert(popup.querySelector('#overviewViewport .forestPerson[data-open="living1"]')?.textContent.includes('Birthday Tomorrow'),'Existing birthday member is visible in the new Family view');
 assert(popup.querySelector('#birthdayWrap').classList.contains('open'),'Upcoming birthday popup opens on app launch');
 assert(popup.querySelector('#birthdayPopupList').textContent.includes('Birthday Tomorrow'));
 assert(!popup.querySelector('#birthdayPopupList').textContent.includes('Departed Relative'),'Deceased excluded from reminders');
 popup.querySelector('#closeBirthdays').click();
 assert(!popup.querySelector('#birthdayWrap').classList.contains('open'),'Birthday popup dismisses');
 assert.equal(errors.length,0,'JS runtime errors: '+errors.join('; '));
 console.log('✓ App-launch upcoming birthday popup and deceased exclusion');
 popupDom.window.close();
 }catch(e){console.error(e);process.exitCode=1;popupDom.window.close()}
},375);



// Seven-person reference family on a 390px iPhone: horizontal generations,
 // separate Sharma and Gupta ancestry trees, one marriage household.
const mobileMembers=[
 {id:'f1',name:'Deavinder Sharma',parents:[],spouses:['m1'],gender:'male',birth:''},
 {id:'m1',name:'Rajni Sharma',parents:[],spouses:['f1'],gender:'female',birth:''},
 {id:'f2',name:'Rajesh Gupta',parents:[],spouses:['m2'],gender:'male',birth:''},
 {id:'m2',name:'Savita Gupta',parents:[],spouses:['f2'],gender:'female',birth:''},
 {id:'uncle',name:'Satish Sharma',parents:[],spouses:[],siblingOf:'f1',gender:'male',birth:'',deceased:true},
 {id:'self',name:'Alankar Sharma',parents:['f1','m1'],spouses:['wife'],gender:'male',birth:'1987-10-31'},
 {id:'wife',name:'Payal Gupta',parents:['f2','m2'],spouses:['self'],gender:'female',birth:'1989-08-21'}
];
const narrowDom=makeWindow(win=>{
 Object.defineProperty(win,'innerWidth',{configurable:true,value:390});
 Object.defineProperty(win,'innerHeight',{configurable:true,value:844});
 win.localStorage.setItem('kinship-family-v1',JSON.stringify(mobileMembers));
 win.localStorage.setItem('shakhayein-self-id','self');
 win.HTMLElement.prototype.scrollTo=function(args){this.scrollLeft=args.left||0};
});
const nd=narrowDom.window.document;
function forestNode(name){
 const p=mobileMembers.find(x=>x.name===name);
 assert(p,'Unknown test person '+name);
 const root=nd.querySelector('.forestPerson[data-open="'+p.id+'"]');
 assert(root,'Missing forest person '+name);
 return root;
}
function chartPos(name){
 const p=mobileMembers.find(x=>x.name===name);
 const el=nd.querySelector('.treeNode[data-open="'+p.id+'"]');
 assert(el,'Missing chart person '+name);
 return {x:parseFloat(el.style.left),y:parseFloat(el.style.top),el};
}
try {
 assert(nd.querySelector('#tree').classList.contains('overview-mode'),'Family forest is the default');
 const trees=nd.querySelectorAll('#forestRail .forestTree');
 assert.equal(trees.length,2,'Two distinct parental ancestor trees');
 assert.equal(trees[0].dataset.forestFamily,'origin','My ancestral tree first');
 assert.equal(trees[1].dataset.forestFamily,'inlaws','My wife’s ancestral tree second');
 assert(trees[0].textContent.includes('Sharma Family'));
 assert(trees[1].textContent.includes('Gupta Family'));
 const firstMembers=Array.from(trees[0].querySelectorAll('.forestPerson')).map(el=>el.dataset.open);
 const secondMembers=Array.from(trees[1].querySelectorAll('.forestPerson')).map(el=>el.dataset.open);
 assert.deepEqual(new Set(firstMembers),new Set(['f1','m1','uncle']),'Paternal uncle remains in Sharma tree');
 assert.deepEqual(new Set(secondMembers),new Set(['f2','m2']),'In-laws are a separate tree');
 const personPosition=(tree,id)=>{
   const el=tree.querySelector('.forestPosition:has(.forestPerson[data-open="'+id+'"])');
   assert(el,'Missing positioned person '+id);
   return {x:parseFloat(el.style.left),y:parseFloat(el.style.top)};
 };
 const father=personPosition(trees[0],'f1'),mother=personPosition(trees[0],'m1'),satish=personPosition(trees[0],'uncle');
 const rajesh=personPosition(trees[1],'f2'),savita=personPosition(trees[1],'m2');
 assert.equal(father.y,mother.y,'Parents must share the same horizontal generation row');
 assert.equal(father.y,satish.y,'Satish must be alongside Deavinder (NOT on a lower row)');
 assert(father.x<satish.x&&mother.x<satish.x,'Satish occupies same-row position after father and mother');
 assert.equal(rajesh.y,savita.y,'Wife’s parents share one horizontal row in their OWN tree');
 assert.equal(father.y,rajesh.y,'Across separate family trees the same generation is aligned');
 const ownTreeWidth=parseFloat(trees[0].style.width),otherTreeWidth=parseFloat(trees[1].style.width);
 assert(ownTreeWidth>390,'A long generation stays horizontal instead of wrapping on iPhone');
 assert(otherTreeWidth>=340,'In-law branch has its own horizontal width');
 assert(nd.querySelector('.forestRail'),'Forest is horizontally scrollable');
 assert.equal(nd.querySelectorAll('.forestHousehold .forestPerson').length,2,'Household appears once, below both family trees');
 assert(nd.querySelector('.forestHousehold').textContent.includes('Alankar Sharma'));
 assert(nd.querySelector('.forestHousehold').textContent.includes('Payal Gupta'));
 assert(nd.querySelector('.forestMarriageHeart'),'Marriage joins household, not ancestor trees');
 assert.equal(nd.querySelectorAll('#overviewViewport .forestPerson').length,7,'No duplicated family member nodes');
 assert(forestNode('Satish Sharma').textContent.includes('Brother of Deavinder'),'Uncle relationship preserved');
 assert(forestNode('Satish Sharma').textContent.includes('Soul departed'));
nd.querySelectorAll('.forestJump')[1].click(); // Navigate directly to wife's independent ancestral tree.
 assert(nd.querySelectorAll('.forestJump').length===2,'Separate tree jump shortcuts');
assert(Array.from(nd.querySelectorAll('.forestJump')).every(btn=>
  !!nd.querySelector('.forestTree[data-forest-id="'+btn.dataset.forestJump+'"]')),'Jump buttons must target valid independent trees');
 trees[1].querySelector('.forestPerson').click();
 assert(nd.querySelector('#modalWrap').classList.contains('open'),'Ancestral cards open the profile');
 nd.querySelector('#closeModal').click();
 nd.querySelector('#modeChart').click();
 assert(nd.querySelector('#tree').classList.contains('chart-mode'));
 const familyZones=nd.querySelectorAll('.chartLane');
 assert.equal(familyZones.length,3,'Chart contains Sharma, Gupta and household zones');
 const chartParents=['Deavinder Sharma','Rajni Sharma','Satish Sharma','Rajesh Gupta','Savita Gupta'].map(chartPos);
 assert(chartParents.every(p=>p.y===chartParents[0].y),'All generation-one members form one HORIZONTAL level, including in-laws');
 const selfBox=chartPos('Alankar Sharma'),wifeBox=chartPos('Payal Gupta');
 assert.equal(selfBox.y,wifeBox.y,'Marriage partners share one generation');
 assert(selfBox.y>chartParents[0].y,'Children below ancestors in chart');
 assert(Math.abs(selfBox.x-wifeBox.x)===208,'Partners occupy adjacent cards in household chart zone');
 assert(chartPos('Satish Sharma').x>chartPos('Rajni Sharma').x,'Satish does not drop below the Gupta parents');
 assert(nd.querySelector('.geneChildDrop[data-child="self"]'),'Own parent line must reach Alankar');
 assert(nd.querySelector('.geneChildDrop[data-child="wife"]'),'Partner parent line must reach Payal');
 assert(nd.querySelectorAll('.geneMarriageLink').length>=3,'Recorded couples must have marriage connectors');
 assert(nd.querySelector('.geneSiblingLink'),'Satish sibling relation must be drawn');
 assert(nd.querySelector('#chartScopeBar [data-chart-scope="all"].active'),'Full ancestry scope is selected');
 const scopes=Array.from(nd.querySelectorAll('#chartScopeBar [data-chart-scope]')).map(b=>b.dataset.chartScope);
 assert.deepEqual(scopes,['all','origin','inlaws','household'],'Provide four meaningful genealogy chart focus choices');
 nd.querySelector('[data-chart-scope="origin"]').click();
 assert.deepEqual(Array.from(nd.querySelectorAll('.chartLane')).map(z=>z.dataset.chartFamily),['origin','household'],'My roots displays only paternal plus my home');
 nd.querySelector('[data-chart-scope="inlaws"]').click();
 assert.deepEqual(Array.from(nd.querySelectorAll('.chartLane')).map(z=>z.dataset.chartFamily),['household','inlaws'],'Partner roots only shows spouse ancestry plus home');
 nd.querySelector('[data-chart-scope="household"]').click();
 assert.deepEqual(Array.from(nd.querySelectorAll('.chartLane')).map(z=>z.dataset.chartFamily),['household'],'Our home is independent from ancestors');
 nd.querySelector('[data-chart-scope="all"]').click();
 assert.equal(nd.querySelectorAll('.chartLane').length,3,'All restores all three logically separated branches');
 assert(nd.querySelectorAll('.treeNode.genePerson').length===7,'Exactly one chart card per person');
 assert(nd.querySelector('.chartGenerationLabel'),'Generations are labeled directly inside the chart');
 assert(nd.querySelector('.chartCanvasHeader'),'Charts have their own visual heading');
 assert(!nd.querySelector('.chartForestZone'),'Old oversized chart boxes are removed');
 nd.querySelector('#zoomCenterFloat').click();
 assert(nd.querySelector('#zoomLevel').textContent.includes('%'),'Center-on-me updates chart zoom readout');
 nd.querySelector('#modeOverview').click();
 assert(nd.querySelector('#tree').classList.contains('overview-mode'));
 nd.querySelector('#skipSplash').click();
 console.log('✓ Seven-person iPhone layout: horizontal generations, two independent ancestor trees, shared marriage household');
}finally { narrowDom.window.close() }
