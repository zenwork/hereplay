import { dieFace, headingClass, scoreboard, total, wordmark } from '../../platform/screens/parts'
import { apply, defaultOptions, setup, view, type GameState, type Options } from './rules'
export function mountBankOrRoll(root: HTMLElement): () => void {
let game: GameState | null = null
let options: Options = { ...defaultOptions }
let seats = 1
let notice = ''
const header = (action = '') => `<header>${wordmark}${action}</header>`
function renderSetup() {
 root.innerHTML = `<div class="shell game" data-theme="yellow">${header()}<main><h1 class="type-display">Bank or roll</h1><p>Push your luck. Bank your points. Know when to stop.</p><label>Players<select id="players">${Array.from({length:10},(_,i)=>`<option value="${i+1}" ${seats===i+1?'selected':''}>${i+1} ${i?'players':'player · solo'}</option>`).join('')}</select></label><div class="row"><label>Rounds<input id="rounds" type="number" min="1" max="99" value="${options.rounds}"></label><label>Solo target<input id="target" type="number" min="1" max="9999" value="${options.target}"></label></div><label>Losing die face<select id="losing">${Array.from({length:6},(_,i)=>`<option value="${i+1}" ${options.losingFace===i+1?'selected':''}>${i+1}</option>`).join('')}</select></label>${notice?`<p role="alert" class="panel error">${notice}</p>`:''}<button id="start" class="primary">Start game</button><p>Roll to build your turn total. Roll the losing face and lose it. Bank to keep your points.</p></main></div>`
 root.querySelector('#start')!.addEventListener('click',()=>{ options={rounds:Number((root.querySelector('#rounds') as HTMLInputElement).value),target:Number((root.querySelector('#target') as HTMLInputElement).value),losingFace:Number((root.querySelector('#losing') as HTMLSelectElement).value)};seats=Number((root.querySelector('#players') as HTMLSelectElement).value);try { game=setup(Array.from({length:seats},(_,i)=>String(i)),options,crypto.getRandomValues(new Uint32Array(1))[0]);notice='';render() } catch {notice='Enter valid game settings.';renderSetup()} })
}
function render() {
 if(!game) return renderSetup()
 const current=game, info=view(current,String(current.seat))!
 const result=current.scores.length===1?(current.scores[0]>=options.target?'Target reached!':'Nice run!'):info.winners.map(i=>`Player ${i+1}`).join(' & ')+(info.winners.length>1?' tie!':' wins!')
 const title=current.finished?result:seats===1?'Your turn':`Player ${current.seat+1}’s turn`
 root.innerHTML=`<div class="shell game" data-theme="yellow">${header('<button id="reset" class="text">New game</button>')}<div class="player-screen"><p class="type-label">${current.finished?'Final scores':`Round ${current.round} of ${options.rounds}`}</p><h2 class="${headingClass(title)}">${title}</h2>${current.finished?`<p>${seats===1?`You scored ${current.scores[0]} points. Target: ${options.target}.`:'Ready for another game?'}</p><div class="actions"><button id="again" class="primary">Play again</button></div>`:`<p class="type-strong" role="status">${notice}</p><div class="turn"></div><div class="actions"><button id="roll" class="primary">Roll the die</button><button id="bank" class="secondary" ${info.canBank?'':'disabled'}>Bank ${current.turnTotal} points</button></div><p class="type-strong">Roll a ${options.losingFace} and lose your turn total.</p>`}</div></div>`
 const turn=root.querySelector('.turn')
 if(current.lastRoll!==null) turn?.append(dieFace(current.lastRoll))
 turn?.append(total('Unbanked',current.turnTotal))
 root.querySelector('.player-screen')!.append(scoreboard(current.scores.map((value,i)=>({label:`Player ${i+1}`,value}))))
 root.querySelector('#reset')!.addEventListener('click',()=>{if(current.finished||confirm('Start a new game? The current game will be lost.')){game=null;notice='';render()}})
 root.querySelector('#again')?.addEventListener('click',()=>{game=null;notice='';render()})
 root.querySelector('#roll')?.addEventListener('click',()=>{game=apply(current,String(current.seat),{type:'roll'},options);notice=game.lastRoll===options.losingFace?`Rolled ${game.lastRoll}. Turn lost.`:`You rolled ${game.lastRoll}.`;render()})
 root.querySelector('#bank')?.addEventListener('click',()=>{game=apply(current,String(current.seat),{type:'bank'},options);notice=`Player ${current.seat+1} banked ${current.turnTotal}.`;render()})
}
render()
return () => { root.replaceChildren() }
}
