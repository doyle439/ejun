// 밸런스 시뮬레이션: index.html 안의 규칙 엔진을 그대로 꺼내 여러 판을 자동으로 돌린다.
// 사용법: node games/world-travel/tools/simulate.js [판 수]
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const E = new Function(src + '\nreturn {NODES, CARDS, newPlayer, takeTurn, posOf, placeStart, HEAD_START};')();

const GAMES = +process.argv[2] || 10000;
const MISSION_OK = 0.75, CH_USE = 0.4, CH_OK = 0.6;
// 한 차례에 걸리는 시간(초) 가정: 주사위 연출·말 이동·도착 장면을 보며 이야기하는 속도
const T = { turn: 20, extraRoll: 6, mission: 25, card: 30, fork: 8, skip: 5, scene: 6, step: 0.3 };

async function simulate({players = 2, diff = 'normal', team = false, policy = () => Math.random() < .5 ? 'alps' : 'boracay'}){
  const r = { wins: Array(players).fill(0), teamWins: [0, 0], turns: [], secs: [] };
  for(let i = 0; i < GAMES; i++){
    let secs = 0;
    const h = {
      roll(p, kind){ if(kind !== 'normal') secs += T.extraRoll; return 1 + Math.floor(Math.random() * 6); },
      challenge(){ if(Math.random() >= CH_USE) return null; secs += T.mission; return Math.random() < CH_OK; },
      choosePath(p){ secs += T.fork; return policy(p); },
      judge(){ secs += T.mission; return Math.random() < MISSION_OK; },
      drawCard(){ secs += T.card - T.mission; return E.CARDS[Math.floor(Math.random() * E.CARDS.length)]; },
      step(){ secs += T.step; },
      arrive(){ secs += T.scene; },
      say(p, text, emoji, kind){ if(kind === 'rest') secs += T.skip; },
    };
    const g = { players: Array.from({length: players}, (_, k) => E.newPlayer('P' + k, '', '', {team: team ? k % 2 : null})), opts: {diff, team}, h };
    g.players.forEach((p, k) => E.placeStart(p, (E.HEAD_START[players] || [])[k] || 0));
    let cur = 0, n = 0;
    while(true){
      const p = g.players[cur];
      if(p.skip === 0) secs += T.turn;
      await E.takeTurn(g, p);
      n++;
      if(p.done) break;
      if(n > 5000) throw new Error('무한 루프?');
      cur = (cur + 1) % players;
    }
    r.wins[cur]++; if(team) r.teamWins[cur % 2]++;
    r.turns.push(n); r.secs.push(secs);
  }
  return r;
}
const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(q * (s.length - 1))]; };
const fmt = r => { const m = r.secs.map(s => s / 60); return `평균 ${avg(m).toFixed(1)}분 (10~90%: ${pct(m,.1).toFixed(1)}~${pct(m,.9).toFixed(1)}분)`; };

(async () => {
  console.log(`판 수 ${GAMES}, 미션 성공 ${MISSION_OK}, 도전 미션 사용 ${CH_USE}·성공 ${CH_OK}`);
  for(const diff of ['easy', 'normal', 'hard']){
    const r = await simulate({players: 2, diff});
    console.log(`2명 ${diff}: ${fmt(r)}, 먼저 하는 사람 승률 ${(100 * r.wins[0] / GAMES).toFixed(1)}%`);
  }
  const solo = await simulate({players: 1});
  console.log(`혼자 자유 여행: ${fmt(solo)}`);
  for(const players of [3, 4]){
    const r = await simulate({players});
    console.log(`${players}명 normal: ${fmt(r)}, 자리별 승률 ${r.wins.map(w => (100 * w / GAMES).toFixed(0) + '%').join(' / ')}`);
  }
  const t = await simulate({players: 4, team: true});
  console.log(`4명 2:2 팀전: ${fmt(t)}, 팀 승률 해님 ${(100 * t.teamWins[0] / GAMES).toFixed(1)}% / 달님 ${(100 * t.teamWins[1] / GAMES).toFixed(1)}%`);
  const m = await simulate({players: 2, policy: p => p.name === 'P0' ? 'alps' : 'boracay'});
  const s = await simulate({players: 2, policy: p => p.name === 'P0' ? 'boracay' : 'alps'});
  console.log(`산길 vs 바다길 맞대결 산길 승률: ${(100 * (m.wins[0] + s.wins[1]) / (2 * GAMES)).toFixed(1)}%`);
})();
