import { useState } from 'react';
import { buildingRentBonus, PROPERTY_RENT_VALUES } from '../../../shared/cards';
import { PropertyColor } from '../../../shared/types';
import { colorDisplayNames, SET_COLORS, setVar } from '../utils/colors';

export default function RentCalculator() {
  const [colour, setColour] = useState<PropertyColor>(PropertyColor.ORANGE);
  const [count, setCount] = useState(3);
  const [buildings, setBuildings] = useState('none');
  const [double, setDouble] = useState(false);
  const rents = PROPERTY_RENT_VALUES[colour];
  const complete = count === rents.length;
  const canBuild = complete && colour !== PropertyColor.RAILROAD && colour !== PropertyColor.UTILITY;
  const base = rents[count - 1];
  const bonus = buildingRentBonus({
    hasHouse: buildings !== 'none',
    hasHotel: buildings === 'hotel',
  }, canBuild);
  const total = (base + bonus) * (double ? 2 : 1);

  return (
    <div className="hp-calculator">
      <label>
        Property set
        <select value={colour} onChange={event => {
          const next = event.target.value as PropertyColor;
          setColour(next);
          setCount(PROPERTY_RENT_VALUES[next].length);
          setBuildings('none');
        }}>
          {SET_COLORS.map(c => (
            <option key={c} value={c}>{c === PropertyColor.RAILROAD ? 'Railroad / Station' : colorDisplayNames[c]}</option>
          ))}
        </select>
      </label>
      <label>
        Cards in this set
        <select value={count} onChange={event => {
          setCount(Number(event.target.value));
          setBuildings('none');
        }}>
          {rents.map((_, i) => <option key={i} value={i + 1}>{i + 1} of {rents.length}</option>)}
        </select>
      </label>
      <label>
        Buildings
        <select value={buildings} disabled={!canBuild} onChange={event => setBuildings(event.target.value)}>
          <option value="none">{canBuild ? 'None' : complete ? 'Not allowed on this set' : 'Complete the set first'}</option>
          <option value="house">House</option>
          <option value="hotel">House and hotel</option>
        </select>
      </label>
      <label className="hp-double">
        <input type="checkbox" checked={double} onChange={event => setDouble(event.target.checked)} />
        Double The Rent
      </label>
      <output aria-live="polite" aria-atomic="true">
        <span><span className="hp-swatch" style={{ background: setVar(colour) }} /> {base}M base{bonus > 0 && ' + ' + bonus + 'M buildings'}{double && ', doubled'}</span>
        <strong>{total}M per opponent charged</strong>
      </output>
    </div>
  );
}
