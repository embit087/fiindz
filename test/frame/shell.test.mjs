// What a session typed, and what of it belongs in a frame. All of these are ways in which agents write commands.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { person } from './made-up/world.mjs';
import { programOf, stepsIn } from '../../lib/frame/setup.mjs';
import { partsOf, programAt, settings, spelledOut, unbracketed, wholesOf } from '../../lib/frame/shell.mjs';
import { namedIn } from '../../lib/frame/sources.mjs';
import { tells } from '../../lib/frame/text.mjs';

const ada = person('ada'),
  root = ada.at('shop');
for (const f of ['report.mjs', 'in/a.csv', 'in/load.mjs', 'my data/b.csv']) ada.put(`shop/${f}`, '1\n');
const steps = (command, ps) => stepsIn([{ command, cwd: root, ps }], { root, sources: [] }),
  files = (command, ps) => [
    ...new Set(namedIn({ command, cwd: root, ps, root }).found.map((f) => path.relative(root, f.path).replaceAll('\\', '/'))),
  ];

test('a command in brackets is whole, and the folder in there counts up to the end of them', () => {
  for (const [c, want] of [
    ['(cd in && node load.mjs a.csv --x 1)', ['cd in && node load.mjs a.csv --x 1']],
    ['(cd in && node load.mjs) && node report.mjs', ['cd in && node load.mjs', 'node report.mjs']],
    ['( cd in; (cd .. && node report.mjs); node load.mjs )', ['node report.mjs', 'cd in && node load.mjs']],
    ['{ node report.mjs in/a.csv; }', ['node report.mjs in/a.csv']],
    [
      'N=$(cd in && node load.mjs a.csv); node report.mjs --n $N',
      ['cd in && node load.mjs a.csv', 'N=$(cd in && node load.mjs a.csv) && node report.mjs --n $N'],
    ],
    ['(cd in && python3 sum.py $(ls *.csv | head -1) | tail -3)', ['cd in && python3 sum.py $(ls *.csv | head -1)']],
  ])
    assert.deepEqual(steps(c), want, c);
  assert.deepEqual(files('(cd in && node load.mjs a.csv) && node report.mjs in/a.csv'), ['in/load.mjs', 'in/a.csv', 'report.mjs']);
  assert.deepEqual(files('N=$(cd in && wc -l a.csv); node report.mjs --total "$(wc -l < in/a.csv)"'), ['in/a.csv', 'report.mjs']);
  assert.deepEqual(files(`python3 -c 'print(open("in/a.csv").read())'; cat in/a.csv`), ['in/a.csv']);
  for (const [c, want] of [
    ['(cd code && node a.mjs)', 'cd code && node a.mjs'],
    ['(cd a && x) && (cd b && y)', '(cd a && x) && (cd b && y)'],
    ['(a (b))', '(a (b))'.slice(1, -1)],
    ['echo (a)', 'echo (a)'],
    ['(', '('],
  ])
    assert.equal(unbracketed(c), want, c);
});

test('a variable that gets its value in the same command is said by that value, and the file behind it is found', () => {
  for (const [c, want] of [
    ['W=in; node report.mjs $W/a.csv --month 11', ['node report.mjs in/a.csv --month 11']],
    ['D="my data" && node report.mjs "$D/b.csv" "${D}/b.csv"', ['node report.mjs "my data/b.csv" "my data/b.csv"']],
    [`D='./my data'; node report.mjs $D/b.csv`, ['node report.mjs "./my data/b.csv"']],
    ['A=1; A=$A/2; node report.mjs --a $A', ['node report.mjs --a 1/2']],
    ['D=$(pwd); cd in; node load.mjs "$D/in/a.csv"', [`cd in && node load.mjs a.csv`]],
    ['(W=in; node report.mjs $W/a.csv); node report.mjs --only $W', ['node report.mjs --only $W']],
    [`W=1; node report.mjs '$W' \\$W`, [`node report.mjs '$W' \\$W`]],
    ['F="a;b"; node report.mjs $F', ['F="a;b" && node report.mjs $F']],
    ['M=$(date +%m); node report.mjs --month $M', ['M=$(date +%m) && node report.mjs --month $M']],
    ['M=$(date +%m); node report.mjs --month "${M:-11} isn\'t"', ['M=$(date +%m) && node report.mjs --month "${M:-11} isn\'t"']],
    ['read -r M; node report.mjs --month $M', ['node report.mjs --month $M']],
  ])
    assert.deepEqual(
      steps(c).map((s) => s.replaceAll(`"${root}/in/a.csv"`, 'a.csv').replace(/"~\/shop\/in\/(a\.csv)"|~\/shop\/in\/(a\.csv)/, 'a.csv')),
      want,
      c,
    );
  assert.deepEqual(files('W=in; node report.mjs $W/a.csv'), ['report.mjs', 'in/a.csv'], 'the file, and not all of its folder');
  assert.deepEqual(files('D="my data"; node report.mjs "$D/b.csv"'), ['report.mjs', 'my data/b.csv']);
  assert.deepEqual(files('DATA=in node report.mjs'), ['in', 'report.mjs'], 'a folder that is given to the program is used');
  assert.deepEqual(files('export DATA=in; node report.mjs'), ['in', 'report.mjs']);
  assert.equal(spelledOut("# it's $W\nW=1; echo $W#a # $W", { comments: false }), '\nW=1; echo 1#a ');
  assert.equal(spelledOut("cat <<'EOF'\nW=2 isn't $W\nEOF\nW=1; echo $W"), "cat <<'EOF'\nW=2 isn't $W\nEOF\nW=1; echo 1");
});

test('a variable is only said by its value where that is sure', () => {
  for (const [c, want] of [
    ['if [ -f a.csv ]; then X=1; else X=2; fi; node report.mjs $X', ['node report.mjs $X']],
    ['if [ -f a.csv ]\nthen\n  X=$(date)\nfi\nnode report.mjs $X', ['node report.mjs $X']],
    ['case $1 in a) X=1;; *) X=2;; esac; node report.mjs $X', ['node report.mjs $X']],
    ['X=1; [ -f a.csv ] && X=2; node report.mjs $X', ['node report.mjs $X']],
    ['[ -n "$X" ] || X=2; node report.mjs $X', ['node report.mjs $X']],
    ['[ -f a.csv ] && X=2 && node report.mjs $X; node in/load.mjs $X', ['node report.mjs 2', 'node in/load.mjs $X']],
    ['! grep -q a a.csv && X=2 || X=3; node report.mjs $X', ['node report.mjs $X']],
    ['cd in && X=2; node load.mjs $X', ['cd in && node load.mjs 2']],
    ['git pull && X=2 && node report.mjs $X', ['node report.mjs 2']],
    ['say() { X=1; }; node report.mjs $X', ['node report.mjs $X']],
    ['X=1; X+=2; node report.mjs $X', ['node report.mjs $X']],
    ['X=1; X=(a b); node report.mjs $X', ['node report.mjs $X']],
    ['X=1; unset X; node report.mjs $X', ['node report.mjs $X']],
    ['X=1; X=2 node report.mjs $X', ['X=2 node report.mjs 1']],
    ['D=$M/in; M=3; node report.mjs $D', ['D=$M/in && node report.mjs $D']],
    [
      'n=0; while [ $n -lt 3 ]; do node report.mjs $n; n=$((n+1)); done; node in/load.mjs $n',
      ['n=0 && while [ $n -lt 3 ]; do node report.mjs $n; n=$((n+1)); done', 'node in/load.mjs $n'],
    ],
    [
      'D=in; for m in 10 11; do X=$m.csv; node report.mjs $D/$X; done; node report.mjs $X',
      ['for m in 10 11; do X=$m.csv; node report.mjs in/$X; done', 'node report.mjs $X'],
    ],
    ['m=3; for m in 1 2; do echo $m; done; node report.mjs $m', ['node report.mjs $m']],
    ['X=1; (X=2; node in/load.mjs $X); node report.mjs $X', ['node in/load.mjs 2', 'node report.mjs 1']],
  ])
    assert.deepEqual(steps(c), want, c);
});

test('what is set for a program belongs to the step, and a key is only named', () => {
  for (const [c, want] of [
    ['MONTH=2026-11 node report.mjs', ['MONTH=2026-11 node report.mjs']],
    ['export MONTH=2026-11 PATH=/x:$PATH; node report.mjs', ['export MONTH=2026-11 && node report.mjs']],
    ['export MONTH=2026-11 && cat in/a.csv | node report.mjs', ['export MONTH=2026-11 && cat in/a.csv | node report.mjs']],
    ['SHOP_API_KEY=$(cat ~/.keys/shop) node report.mjs', ['SHOP_API_KEY=[hidden] node report.mjs']],
    ['export SHOP_TOKEN=$(security find-generic-password -w); node report.mjs', ['export SHOP_TOKEN=[hidden] && node report.mjs']],
    ['NO_COLOR=1 NODE_OPTIONS=--trace-warnings node report.mjs', ['node report.mjs']],
    ['PW=hunter2horse; node report.mjs ada $PW', ['PW=[hidden] && node report.mjs ada $PW']],
    [`P='hunter2horse' && node report.mjs --user ada "$P"`, ['P=[hidden] && node report.mjs --user ada "$P"']],
    ['export AUTH="X-Shop: a!b"; curl -H "$AUTH" https://example.com/a', ['export AUTH=[hidden] && curl -H "$AUTH" https://example.com/a']],
    ['P=hunter2horse; echo $P | node report.mjs', ['P=[hidden] && echo $P | node report.mjs']],
    ['P=hunter2horse; X=a-$P; node report.mjs $X', ['P=[hidden] && node report.mjs a-$P']],
    ['for m in 10 11; do PIN=4711 node report.mjs $m; done', ['for m in 10 11; do PIN=[hidden] node report.mjs $m; done']],
    [
      'export DB_URL=postgres://ada:hunter2horse@db.example/shop; node report.mjs',
      ['export DB_URL=postgres://[hidden]@db.example/shop && node report.mjs'],
    ],
    [
      'N="$(PIN=4711 node count.mjs)" && node report.mjs "$N"',
      ['PIN=[hidden] node count.mjs', 'N="$(PIN=[hidden] node count.mjs)" && node report.mjs "$N"'],
    ],
    [`node report.mjs "where P=a1b2c's" --x 'P=a1b2c'`, [`node report.mjs "where P=a1b2c's" --x 'P=a1b2c'`]],
    ['MODEL=opus-5.5; node report.mjs --with $MODEL', ['node report.mjs --with opus-5.5']],
    [`Q='select sum(net) from orders'; sqlite3 shop.db "$Q"`, ['sqlite3 shop.db "select sum(net) from orders"']],
  ])
    assert.deepEqual(steps(c), want, c);
  for (const [name, value, may] of [
    ['M', '2026-11', true],
    ['M', 'november', true],
    ['V', 'v0.17.0', true],
    ['Q', '2026-q3', true],
    ['F', `'*.csv'`, true],
    ['F', 'orders2026q3.csv', true],
    ['D', '~/my\\ data/a1b2c3d4', true],
    ['D', `'C:\\a1b2c3d4'`, true],
    ['M', '$(date +%m)', true],
    ['B', `'{"month":11}'`, true],
    ['M', '"$1"', true],
    ['MONKEY_AGE', '3', true],
    ['key', 'region', true],
    ['SORT_KEY', 'region', true],
    ['key', 'hunter2horse', false],
    ['KEY', 'november', false],
    ['D', '$ROOT/q3a', true],
    ['D', '.cache/shop/2026a1', true],
    ['D', "'app/[lang]/[id]/page.tsx'", true],
    ['P', '$!', true],
    ['N', '${F%.csv}', true],
    ['M', '${1:-november}', true],
    ['TO', '"ada@example.com"', true],
    ['', '', true],
    ['X', '${1:-hunter2horse}', false],
    ['X', '"${X-hunter2horse}"', false],
    ['X', 'aB3/x9Kq', false],
    ['X', 'hunter2', false],
    ['X', 'ada:hunter2horse', false],
    ['X', 'hunter2horse', false],
    ['X', 'Tr0ub4dor', false],
    ['X', 'c0rrect!', false],
    ['SHOP_PASS', 'november', false],
    ['apiKey', '1', false],
    ['GH_PAT', '$(cat ~/.x)', false],
  ])
    assert.equal(tells(name, value), may, `${name}=${value}`);
  assert.deepEqual(settings('export A=1 B="x y"'), [
    { name: 'A', text: 'A=1', all: true },
    { name: 'B', text: 'B="x y"', all: true },
  ]);
  assert.equal(settings('A=1 node x.mjs'), null);
  assert.deepEqual(programAt('A=1 timeout -k 5 60 env B=2 node x.mjs C=3'), [['A=1', 'B=2'], 'node x.mjs C=3']);
});

test('what stands around a program is no part of the step', () => {
  for (const c of [
    'time node report.mjs a.csv',
    'timeout 60 node report.mjs a.csv 2>&1 | tail -5',
    `perl -e 'alarm 60; exec @ARGV' node report.mjs a.csv`,
    'if [ -f a.csv ]; then node report.mjs a.csv; fi',
    "# let's see\nnode report.mjs \\\n   a.csv # don't",
    'OUT=$(node report.mjs a.csv); echo "$OUT"',
    'nice -n 10 node report.mjs a.csv | less',
  ])
    assert.deepEqual(steps(c), ['node report.mjs a.csv'], c);
  assert.deepEqual(steps('node report.mjs -p 3000 -c a.csv -e live'), ['node report.mjs -p 3000 -c a.csv -e live'], 'options of the script');
  assert.deepEqual(steps('node -e "x()"; python3 -I -c "y()"; perl -pe s/a/b/ a.csv; bash -lc "node x.mjs"; node --input-type=module -e "z()"'), []);
  assert.deepEqual(steps('cat package.json | jq .scripts; curl -s localhost:3000 | python3 -m json.tool'), [
    'curl -s localhost:3000 | python3 -m json.tool',
  ]);
});

test('a loop is one step, as it was typed, and a function is none', () => {
  const loop = 'for m in 10 11; do node report.mjs --month $m; done';
  assert.deepEqual(steps(`${loop}; node report.mjs --all`), [loop, 'node report.mjs --all']);
  assert.deepEqual(steps('m=3\nfor m in 10 11\ndo\n  node report.mjs --month $m\ndone'), [loop], 'its variable is not the one before it');
  for (const c of [
    'for f in in/*.csv; do (cd in && node load.mjs "$f") || break; done',
    'for m in 10 11; do node report.mjs --month $m | tail -3; done',
    'while read -r m; do node report.mjs --month "$m" && echo ok || exit 1; done < months.txt',
    'for a in 1 2; do for b in 3 4; do node report.mjs $a $b; done; done | sort',
    'for c in de fr; do case $c in de) X=1;; *) X=2;; esac; node report.mjs $X; done',
    'for m in 10 11; do if [ -f $m.csv ]; then node report.mjs $m.csv; else { echo no; } fi; done',
    'for m in 10 11; do node report.mjs $m & done',
  ])
    assert.deepEqual(steps(c), [c]);
  assert.deepEqual(steps('for m in 10 11; do node report.mjs $m 2>/dev/null; done'), ['for m in 10 11; do node report.mjs $m ; done']);
  assert.deepEqual(steps('run() { node report.mjs "$1"; { node in/load.mjs "$1"; }; node report.mjs; }\nrun a; node report.mjs b'), [
    'node report.mjs b',
  ]);
  assert.deepEqual(steps('say() { echo hi }\nnode report.mjs b'), ['node report.mjs b']);
  assert.deepEqual(wholesOf('(for a in 1; do x $a; done) && y'), ['(', 'for a in 1; do x $a; done', ')', 'y']);
});

test('two commands at the same time are two steps', () => {
  assert.deepEqual(steps('node serve.mjs & node report.mjs a.csv &>/dev/null; wait'), ['node serve.mjs &', 'node report.mjs a.csv &>/dev/null']);
  assert.deepEqual(steps('if node check.mjs a.csv; then (cd in && node load.mjs); else node report.mjs >&2; fi'), [
    'node check.mjs a.csv',
    'cd in && node load.mjs',
    'node report.mjs >&2',
  ]);
});

test('the same program is the same step, however it is called', () => {
  for (const c of [
    'MONTH=10 node report.mjs',
    'export MONTH=10 && node report.mjs a.csv',
    'cd sub && timeout 60 node report.mjs',
    'cat a.csv | node report.mjs',
    'D=$(pwd) && node report.mjs $D',
  ])
    assert.equal(programOf(c), 'node report.mjs', c);
  assert.notEqual(programOf('curl -s https://example.com/a | jq .a'), programOf('curl -s https://example.com/a | jq .b'));
});

test('PowerShell says it in its own way', () => {
  assert.deepEqual(steps(`$env:MONTH = '2026-11'; & node report.mjs`, true), [`export MONTH='2026-11' && node report.mjs`]);
  assert.equal(
    spelledOut('$W = \'C:\\my data\'; node r.mjs "$W\\a.csv" $W\\b.csv', { ps: true }),
    '$W = \'C:\\my data\'; node r.mjs "C:\\my data\\a.csv" "C:\\my data"\\b.csv'.replace('"C:\\my data"\\b.csv', '"C:\\my data"\\b.csv'),
  );
  assert.deepEqual(partsOf('Set-Location C:\\x; node a.mjs "b\\"'), ['Set-Location C:\\x', 'node a.mjs "b\\"']);
});

test('a long or an odd one takes no time', () => {
  for (const c of [
    '$('.repeat(4000),
    `${'A=1 '.repeat(5000)}(`,
    '#a'.repeat(50000),
    `A=1;${'$A'.repeat(50000)}`,
    '"'.repeat(99999),
    `A=${'x'.repeat(300000)}<`,
    '<<E\n'.repeat(5000),
    Array.from({ length: 9000 }, (_, i) => `A${i}=$A${i - 1};`).join(''),
    'for a in b;'.repeat(9000),
    'if a; then '.repeat(9000),
    '[ a ] && '.repeat(9000),
    'A=1;('.repeat(9000),
    '('.repeat(30000),
  ]) {
    const began = process.cpuUsage(); // what this program needs, however busy the computer is
    steps(c);
    namedIn({ command: c, cwd: root });
    assert.ok(process.cpuUsage(began).user < 3e6, c.slice(0, 20));
  }
});
