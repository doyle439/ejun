// 밸런스 시뮬레이션: index.html 안의 규칙 엔진을 그대로 꺼내 여러 판을 자동으로 돌린다.
// 사용법: node games/world-travel/tools/simulate.js [판 수] [미션 성공률]
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const E = new Function(src + '\nreturn {NODES, CARDS, newPlayer, takeTurn, posOf};')();

const GAMES = +process.argv[2] || 20000;
const MISSION_OK = process.argv[3] !== undefined ? +process.argv[3] : 0.75;

// 한 차례에 걸리는 시간(초) 가정: 아이 둘이 화면을 보며 말하고 노는 속도
const T = { turn: 20, extraRoll: 6, mission: 30, card: 35, fork: 10, skip: 5, step: 0.3 };

async function simulate(policy){
  const res = { wins:[0,0], turns:[], secs:[], land:{}, pathWin:{mountain:0, sea:0}, pathCount:{mountain:0, sea:0}, skips:[] };
  for(let i = 0; i < GAMES; i++){
    let secs = 0, skips = 0;
    const h = {
      roll(p, kind){ if(kind !== 'normal') secs += T.extraRoll; return 1 + Math.floor(Math.random() * 6); },
      choosePath(p){ secs += T.fork; return policy(p); },
      judge(){ secs += T.mission; return Math.random() < MISSION_OK; },
      drawCard(){ secs += T.card - T.mission; return E.CARDS[Math.floor(Math.random() * E.CARDS.length)]; },
      step(){ secs += T.step; },
      say(p, text, emoji, kind){ if(kind === 'rest'){ secs += T.skip; skips++; } },
    };
    const g = { players: [E.newPlayer('A','',''), E.newPlayer('B','','')], h };
    let cur = 0, n = 0;
    while(true){
      const p = g.players[cur];
      if(p.skip === 0) secs += T.turn;
      await E.takeTurn(g, p);
      n++;
      const pos = E.posOf(p); res.land[pos] = (res.land[pos] || 0) + 1;
      if(p.done) break;
      if(n > 2000) throw new Error('무한 루프?');
      cur = 1 - cur;
    }
    const w = g.players[cur];
    res.wins[cur]++;
    res.turns.push(n); res.secs.push(secs); res.skips.push(skips);
    for(const p of g.players) if(p.path) res.pathCount[p.path]++;
    if(w.path) res.pathWin[w.path]++;
  }
  return res;
}
const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(q * (s.length - 1))]; };

(async () => {
  const r = await simulate(() => Math.random() < 0.5 ? 'alps' : 'boracay');
  const mins = r.secs.map(s => s / 60);
  console.log(`판 수 ${GAMES}, 미션 성공률 ${MISSION_OK}`);
  console.log(`한 판 차례 수(두 사람 합): 평균 ${avg(r.turns).toFixed(1)}  (10%~90%: ${pct(r.turns,.1)}~${pct(r.turns,.9)})`);
  console.log(`예상 플레이 시간: 평균 ${avg(mins).toFixed(1)}분  (10%~90%: ${pct(mins,.1).toFixed(1)}~${pct(mins,.9).toFixed(1)}분)`);
  console.log(`쉬는 차례 수(한 판): 평균 ${avg(r.skips).toFixed(1)}`);
  console.log(`먼저 하는 사람 승률: ${(100 * r.wins[0] / GAMES).toFixed(1)}%`);
  const wr = k => (100 * r.pathWin[k] / r.pathCount[k] * 2).toFixed(1);
  // 산길만 vs 바다길만 두 사람이 다르게 갔을 때 승률
  const m = await simulate(p => p.name === 'A' ? 'alps' : 'boracay');
  const s = await simulate(p => p.name === 'A' ? 'boracay' : 'alps');
  const mountainWin = (m.wins[0] + s.wins[1]) / (2 * GAMES);
  console.log(`산길 vs 바다길 맞대결에서 산길 승률: ${(100 * mountainWin).toFixed(1)}%`);
  const top = Object.entries(r.land).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([id, c]) => `${E.NODES[id].name} ${(100 * c / r.turns.reduce((a,b)=>a+b,0)).toFixed(1)}%`);
  console.log('차례가 끝날 때 가장 자주 서 있는 칸:', top.join(', '));
})();
