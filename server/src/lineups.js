export const LINEUPS = Object.freeze({
  'Mumbai Meteors': Object.freeze({
    batters: Object.freeze([
      'Aarav Mehta', 'Kabir Shah', 'Rohan Iyer', 'Dev Malhotra', 'Arjun Rao',
      'Neel Kapoor', 'Ishaan Verma', 'Kunal Desai', 'Manav Joshi', 'Pranav Nair', 'Vihaan Rao',
    ]),
    bowlers: Object.freeze(['Ishaan Verma', 'Kunal Desai', 'Pranav Nair', 'Kabir Shah', 'Dev Malhotra']),
  }),
  'Delhi Dynamos': Object.freeze({
    batters: Object.freeze([
      'Aditya Sen', 'Ritvik Bose', 'Samar Khanna', 'Naman Gill', 'Abeer Sethi',
      'Lakshya Roy', 'Dhruv Bhat', 'Kartik Anand', 'Yuvraj Sood', 'Taran Puri', 'Mihir Dutt',
    ]),
    bowlers: Object.freeze(['Lakshya Roy', 'Dhruv Bhat', 'Kartik Anand', 'Taran Puri', 'Samar Khanna']),
  }),
});

export function getLineup(team) {
  return LINEUPS[team] ?? null;
}
