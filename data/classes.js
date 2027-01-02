const CLASSES = {
  warrior: {
    id:'warrior', name:'Warrior', symbol:'⚔', desc:'Wide sword sweeps',
    baseHp:85, baseAtk:10, baseDef:5, speed:4.2, reach:1.72, interval:0.46,
    skill:{name:'Shieldwall', desc:'Block all hits for 1.6s', cd:5, effect:'block'}
  },
  rogue: {
    id:'rogue', name:'Rogue', symbol:'🗡', desc:'Quick dagger strikes',
    baseHp:55, baseAtk:13, baseDef:2, speed:4.9, reach:1.32, interval:0.31,
    skill:{name:'Smoke Bomb', desc:'Stun foes, then hit for 2×', cd:4, effect:'stun_crit'}
  },
  mage: {
    id:'mage', name:'Mage', symbol:'✦', desc:'Ranged arcane bolts',
    baseHp:45, baseAtk:8, baseDef:2, speed:4.2, reach:4.6, interval:0.5,
    skill:{name:'Arcane Burst', desc:'Blast nearby foes for 45+', cd:6, effect:'magic_burst'}
  }
};
