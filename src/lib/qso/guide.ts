// What you send in each QSO format, over by over, as the simulator's stations
// take it: shown beside the QSO on request. The tests send every line of it to
// a station and check that the contact is completed.

import type { Format, Opener } from './bot';

export interface GuideStep {
  what: string;
  /** An example, with your own details in it. */
  send: string;
}

interface Me {
  call: string;
  name: string;
  qth: string;
  /** Empty for a city-state. */
  state: string;
  skcc: string;
}

export function guideFor(format: Format, opener: Opener, me: Me, their: string): GuideStep[] {
  const { call, name } = me;
  const region = me.state || me.qth;
  const place = me.state && me.state !== me.qth ? `${me.qth} ${me.state}` : me.qth;
  const cq: Partial<Record<Format, string>> = { contest: 'CQ TEST', sst: 'CQ SST', pota: 'CQ POTA', sota: 'CQ SOTA', skcc: 'CQ SKCC' };
  // You called CQ and they answered: your reply starts with their callsign, so they know it is for them.
  const to = opener === 'you' ? `${their} ` : '';
  const first: GuideStep =
    format === 'pileup' || opener === 'you'
      ? { what: 'Call CQ with your callsign.', send: `${cq[format] ?? 'CQ CQ'} DE ${call} ${call} K` }
      : { what: 'Answer their CQ with your callsign.', send: ['ragchew', 'licw', 'skcc'].includes(format) ? `${their} DE ${call} ${call} K` : call };
  switch (format) {
    case 'pileup':
      return [
        first,
        { what: 'Send the callsign of one station that called.', send: their },
        { what: 'Copy its report and region, then thank it. The others call again.', send: `TU ${region}` },
      ];
    case 'contest':
      return [first, { what: 'Send 5NN and your serial number.', send: `${to}5NN 001` }];
    case 'sst':
      return [first, { what: 'Send your name and region.', send: `${to}${name} ${region}` }];
    case 'pota':
    case 'sota':
      return [first, { what: 'Send their report and your region.', send: `${to || 'BK '}UR 5NN 5NN ${region} ${region} BK` }];
    case 'skcc':
      return [
        first,
        { what: 'Send their report, your region, your name and your SKCC number (or NONE).', send: `${to}UR 599 599 ${region} NAME ${name} NR ${me.skcc || 'NONE'} BK` },
        { what: 'Sign off.', send: `TU 73 ${their} DE ${call} <SK>` },
      ];
    default:
      return [
        first,
        { what: 'Send their report, your name and your QTH (your location).', send: `R UR RST 599 599 = NAME ${name} ${name} = QTH ${place} = HW? ${their} DE ${call} K` },
        { what: 'Answer what they tell you or ask, or sign off.', send: `TNX FER QSO 73 ${their} DE ${call} <SK>` },
      ];
  }
}
