import { parseNominatim } from './geocode';

/** Shape mirrors Nominatim's `format=jsonv2` search response. */
const payload = [
  {
    place_id: 1,
    display_name: 'Obelisco, Buenos Aires, Argentina',
    lat: '-34.6037385',
    lon: '-58.3815704',
  },
  {
    place_id: 2,
    display_name: 'Constitución, Buenos Aires',
    lat: '-34.6278',
    lon: '-58.3803',
  },
];

describe('parseNominatim', () => {
  it('maps items to ordered places with numeric coordinates', () => {
    expect(parseNominatim(payload)).toEqual([
      { label: 'Obelisco, Buenos Aires, Argentina', lat: -34.6037385, lng: -58.3815704 },
      { label: 'Constitución, Buenos Aires', lat: -34.6278, lng: -58.3803 },
    ]);
  });

  it('skips junk entries (missing/invalid fields) but keeps the rest', () => {
    const mixed = [
      ...payload,
      { place_id: 3 }, // no name/coords
      { display_name: 'x', lat: 'not-a-number', lon: '1' },
      { display_name: 'y', lat: '1', lon: null },
      null,
    ];
    expect(parseNominatim(mixed)).toHaveLength(2);
  });

  it('returns [] for non-array payloads', () => {
    expect(parseNominatim(undefined)).toEqual([]);
    expect(parseNominatim({ error: 'Unable to geocode' })).toEqual([]);
  });
});
