import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/app';
import { storage } from '../server/storage';
import { getRankingsFromGames } from '../shared/week';

test('point differential outranks wins and points for breaks equal margins', () => {
  const games = [['A','B',21,20],['A','C',21,20],['B','C',21,1]].map(([a,b,x,y]) =>
    ({team1Id:String(a), team2Id:String(b), team1Score:Number(x), team2Score:Number(y), completed:true}));
  const teams = ['A','B','C'].map(id => ({id}));
  assert.equal(getRankingsFromGames(teams, games)[0].team.id, 'B');
  assert.equal(getRankingsFromGames(teams, [games[0], {...games[2], team1Score:22, team2Score:20}])[0].team.id, 'B');
});

test('weekly substitutions, playoff seeds, photo access and ladder completion', async t => {
  let league: any;
  t.mock.method(storage, 'createLeague', (data: any) => league = { id: 1, history: [], ...data });
  t.mock.method(storage, 'getLeague', () => structuredClone(league));
  t.mock.method(storage, 'touchLeague', async () => {});
  t.mock.method(storage, 'updateLeague', (_: number, data: any) => Object.assign(league, data));
  t.mock.method(storage, 'replaceWeek', (_: number, prev: unknown, next: unknown) => {
    assert.deepEqual(prev, league.currentWeek);
    league.currentWeek = next;
    return true;
  });
  t.mock.method(storage, 'setPhoto', (_: number, id: string, photo: string) => {
    league.settings.photos = { [id]: photo };
  });
  const server = (await createApp()).listen(0, '127.0.0.1');
  t.after(() => { server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  async function call(path: string, body?: unknown, method = 'POST', status = 200, code = league?.joinCode || '') {
    const res = await fetch('http://127.0.0.1:' + (address as {port:number}).port + '/api/leagues' + (path ? '/1/' + path : ''), {
      method, body: JSON.stringify(body), headers: {'Content-Type':'application/json','X-League-Code': code},
    });
    const data = await res.json();
    assert.equal(res.status, status, JSON.stringify(data));
    return data;
  }
  const subs = ['Seb','John','Dan'].map((name,i) => ({ playerId: String(i+1), name }));
  await call('', {name:'Test'});
  await call('generate-week', {subs:[subs[0],subs[0]]}, 'POST', 400);
  const {currentWeek: first} = await call('generate-week', {subs});
  const teamId = first.teams[0].id;
  subs[0].name = 'Alex';
  await call('substitutions', {teamId,subs}, 'PUT');
  const week = league.currentWeek;
  const slot = week.teams.find((team:any) => team.players.some((p:any) => p.subName === 'Alex'));
  assert.ok(slot);
  const score = (g:any) => call('submit-score', {gameId:g.id,round:g.round,team1Score:21,team2Score:15});
  const game = week.games.find((g:any) => [g.team1Id,g.team2Id].includes(slot.id));
  await score(game);
  assert.equal(league.players[0][game.team1Id === slot.id ? 'seasonWins' : 'seasonLosses'], 1);
  await call('undo-score', {gameId:game.id,round:game.round});
  assert.equal(league.players[0].seasonWins + league.players[0].seasonLosses, 0);
  for (const g of week.games) await score(g);
  const rr = league.currentWeek;
  const ids = getRankingsFromGames(rr.teams, rr.games).map(r => r.team.id);
  assert.deepEqual(rr.semifinalGames.map((g:any) => [g.team1Id,g.team2Id]), [[ids[0],ids[3]],[ids[1],ids[2]]]);
  for (const g of rr.semifinalGames) await score(g);
  for (const g of league.currentWeek.finalGames) await score(g);
  assert.equal(league.currentWeek.phase, 'complete');
  // Each player played three round-robin games and two playoffs.
  assert.ok(league.players.every((p:any) => p.seasonWins + p.seasonLosses === 5));
  assert.equal(league.players.reduce((sum:number,p:any) => sum + p.seasonPoints, 0), 48);
  await call('generate-week', {});
  assert.ok(league.history[0].teams.some((team:any) => team.players.some((p:any) => p.subName === 'Alex')));
  assert.ok(league.currentWeek.teams.every((team:any) => team.players.every((p:any) => !p.subName)));
  const photo = 'data:image/jpeg;base64,/9j/2Q==';
  await call('players/1/photo', {photo}, 'PUT', 403, 'wrong');
  await call('players/1/photo', {photo}, 'PUT');
  // League detail is served under /1, unlike the create route.
  const detail = async (code: string) => (await fetch('http://127.0.0.1:' + address.port + '/api/leagues/1',
    {headers:{'X-League-Code':code}})).json();
  assert.equal((await detail(league.joinCode)).photos['1'], photo);
  assert.ok(!JSON.stringify(await detail('')).includes(photo));
  await call('', {name:'Test ladder',format:'ladder'});
  await call('generate-week', {subs});
  for (let roundNumber = 1; roundNumber <= 6; roundNumber++) {
    for (const courtNumber of [1,2]) await call('ladder-score',{roundNumber,courtNumber,team1Score:21,team2Score:13});
    if (roundNumber < 6) await call('ladder-advance',{});
  }
  assert.equal(league.currentWeek.phase, 'complete');
  assert.equal(league.players[0].seasonWins + league.players[0].seasonLosses, 6);
  await call('undo-ladder-score', {roundNumber:6,courtNumber:2});
  assert.equal(league.currentWeek.phase, 'playing');
});
