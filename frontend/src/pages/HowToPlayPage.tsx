import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import Card from '../components/Card';
import SiteHeader, { REPO_URL } from '../components/SiteHeader';
import { createDeck, PROPERTY_RENT_VALUES, PROPERTY_SET_SIZES, HOUSE_RENT_BONUS, HOTEL_RENT_BONUS } from '../../../shared/cards';
import { EDITIONS, EDITION_LABELS, isEdition, localiseDeck } from '../../../shared/edition';
import type { Edition } from '../../../shared/edition';
import { ActionType, CardType, PropertyColor, RentType } from '../../../shared/types';
import type { ActionCard, AnyCard, PropertyCard, PropertyWildcard, RentCard } from '../../../shared/types';
import { getEdition, money, setEdition } from '../utils/edition';
import { colorDisplayNames, SET_COLORS, setVar } from '../utils/colors';
import { ACTION_NAMES } from '../utils/playLabel';
import TipLink from '../components/TipLink';

/*
 * The full rules, written to match what the game engine does. The card counts,
 * set sizes and rent come from the deck itself, so they can't drift from it.
 */

const SECTIONS = [
  ['goal', 'The goal'],
  ['turn', 'Your turn'],
  ['places', 'Where cards go'],
  ['sets', 'Property sets'],
  ['wildcards', 'Wildcards'],
  ['actions', 'Action cards'],
  ['rent', 'Charging rent'],
  ['paying', 'Paying up'],
  ['no', 'Just Say No'],
  ['online', 'Playing online'],
  ['editions', 'US and UK cards'],
] as const;

const ACTION_ORDER: ActionType[] = [
  ActionType.PASS_GO,
  ActionType.DEBT_COLLECTOR,
  ActionType.ITS_MY_BIRTHDAY,
  ActionType.SLY_DEAL,
  ActionType.FORCE_DEAL,
  ActionType.DEAL_BREAKER,
  ActionType.JUST_SAY_NO,
  ActionType.DOUBLE_THE_RENT,
  ActionType.HOUSE,
  ActionType.HOTEL,
];

const ACTION_TEXT: Record<ActionType, () => string> = {
  PASS_GO: () => 'Draw 2 more cards.',
  DEBT_COLLECTOR: () => `Pick one player. They pay you ${money(5)}.`,
  ITS_MY_BIRTHDAY: () => `Every other player pays you ${money(2)}.`,
  SLY_DEAL: () => 'Take one property from another player. It can’t come from a complete set.',
  FORCE_DEAL: () => 'Swap one of your properties for one of another player’s. Neither card can be in a complete set.',
  DEAL_BREAKER: () => 'Take a whole complete set from another player, with any house and hotel on it.',
  JUST_SAY_NO: () => 'Cancel an action played against you. Play it when you’re asked to answer. It doesn’t use a play.',
  DOUBLE_THE_RENT: () => 'Play it with a rent card to double what everyone pays. It uses a play of its own.',
  HOUSE: () => `Put it on a complete set to add ${money(HOUSE_RENT_BONUS)} to its rent. Not on ${colorDisplayNames.RAILROAD.toLowerCase()}s or utilities.`,
  HOTEL: () => `Put it on a complete set that has a house to add ${money(HOTEL_RENT_BONUS)} more.`,
};

/** One of each distinct card in the deck, with how many of it there are. */
function tally<T extends AnyCard>(cards: T[], key: (c: T) => string) {
  const seen = new Map<string, { card: T; count: number }>();
  for (const card of cards) {
    const k = key(card);
    const entry = seen.get(k);
    if (entry) entry.count++;
    else seen.set(k, { card, count: 1 });
  }
  return [...seen.values()];
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="hp-section" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
    </section>
  );
}

function Count({ n }: { n: number }) {
  return <span className="hp-count">×{n}</span>;
}

export default function HowToPlayPage() {
  // The guide follows the edition picked here; put back whatever the app had on the way out
  // ?cards=UK opens it on the cards a game is using
  const [edition, setEd] = useState<Edition>(getEdition);
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get('cards')?.toUpperCase();
    if (isEdition(asked)) setEd(asked);
    const before = getEdition();
    return () => setEdition(before);
  }, []);
  setEdition(edition);

  useEffect(() => {
    const before = document.title;
    document.title = 'How to play Monopoly Deal · Rules and card guide';
    return () => { document.title = before; };
  }, []);

  // Undo the shuffle so the guide hydrates with the same examples in every browser.
  const deck: AnyCard[] = useMemo(() => {
    const cards = createDeck().sort((a, b) => Number(a.id.slice(5)) - Number(b.id.slice(5)));
    return localiseDeck(cards, edition);
  }, [edition]);
  const of = <T extends AnyCard>(type: string) => deck.filter(c => c.type === type) as T[];
  const moneyCards = tally(of<AnyCard>(CardType.MONEY), c => String(c.value));
  const properties = of<PropertyCard>(CardType.PROPERTY);
  // The deck comes shuffled; list cards in board order
  const rank = (colors: PropertyColor[] = []) => colors.length > 2 ? 99 : SET_COLORS.indexOf(colors[0]) * 10 + SET_COLORS.indexOf(colors[1] ?? colors[0]) / 10;
  const byBoard = <T extends { card: { colors?: PropertyColor[] } }>(a: T, b: T) => rank(a.card.colors) - rank(b.card.colors);
  const wilds = tally(of<PropertyWildcard>(CardType.PROPERTY_WILDCARD), c => c.colors.join('/')).sort(byBoard);
  const actions = tally(of<ActionCard>(CardType.ACTION), c => c.actionType);
  const rents = tally(of<RentCard>(CardType.RENT), c => (c.rentType === RentType.WILD ? 'wild' : (c.colors ?? []).join('/'))).sort(byBoard);
  const actionsInOrder = ACTION_ORDER.map(t => actions.find(a => a.card.actionType === t)!).filter(Boolean);
  const twoColourWilds = wilds.filter(w => w.card.colors.length === 2);
  const multiWild = wilds.find(w => w.card.colors.length > 2);
  const sample = (color: PropertyColor) => properties.find(p => p.color === color)!;
  const railroads = `${colorDisplayNames.RAILROAD.toLowerCase()}s`;

  const total = (group: { count: number }[]) => group.reduce((n, g) => n + g.count, 0);
  const deckSummary: [number, string][] = [
    [total(moneyCards), 'money'],
    [properties.length, 'properties'],
    [total(wilds), 'wildcards'],
    [total(actions), 'actions'],
    [total(rents), 'rent cards'],
  ];

  return (
    <div className="lp hp">
      <SiteHeader>
        <a href="/#play">Play free</a>
        <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
        <TipLink className="lp-nav-tip" />
      </SiteHeader>

      <header className="hp-hero">
        <span className="lp-pill">Rules</span>
        <h1>How to play Monopoly Deal</h1>
        <p className="lp-lede">
          Collect three complete property sets before anyone else. Bank money, charge rent and steal from your friends
          to get there. Playing head-to-head? See the <a href="/two-player">two-player guide</a>.
        </p>
        <div className="hp-edition" role="radiogroup" aria-label="Show the cards from">
          {EDITIONS.map(e => (
            <button key={e} type="button" role="radio" aria-checked={edition === e} onClick={() => setEd(e)}>
              {EDITION_LABELS[e]}
            </button>
          ))}
        </div>
      </header>

      <div className="hp-body">
        <div className="hp-layout">
          <nav className="hp-toc" aria-label="On this page">
            <p className="hp-toc-title">On this page</p>
            <ol>
              {SECTIONS.map(([id, title]) => (
                <li key={id}><a href={`#${id}`}>{title}</a></li>
              ))}
            </ol>
          </nav>

          <article className="hp-main">
            <Section id="goal" title="The goal">
              <p>
                Be the first to have <strong>three complete property sets, each a different colour</strong>. A set is
                complete when it has as many cards as its colour needs, wildcards included. Two complete sets of the same
                colour only count once.
              </p>
              <p>
                The game checks after every move, so you can win on someone else’s turn, for example when they pay you
                with the property you were missing.
              </p>
              <p className="hp-aside">
                Two to five players. Everyone starts with 5 cards and the first player is picked at random. The deck has{' '}
                {deck.length} cards:{' '}
                {deckSummary.map(([n, label]) => `${n} ${label}`).join(', ')}.{' '}
                When the draw pile runs out, the discard pile is shuffled to make a new one.
              </p>
            </Section>

            <Section id="turn" title="Your turn">
              <ol className="hp-steps">
                <li>
                  <span className="lp-num">1</span>
                  <h3>Draw 2</h3>
                  <p>Start by drawing 2 cards. If your hand is empty, draw 5 instead.</p>
                </li>
                <li>
                  <span className="lp-num">2</span>
                  <h3>Play up to 3</h3>
                  <p>Bank a card, lay down a property or play an action. Each one uses a play. Playing your third card ends your turn automatically, or you can stop early.</p>
                </li>
                <li>
                  <span className="lp-num">3</span>
                  <h3>End your turn</h3>
                  <p>If you’re holding more than 7 cards, discard down to 7. You choose which cards go.</p>
                </li>
              </ol>
              <p>
                Some things don’t use a play: answering with <strong>Just Say No</strong>, and moving a wildcard to its
                other colour. While someone is still answering a card you played, you can’t play again or end your turn.
              </p>
            </Section>

            <Section id="places" title="Where cards go">
              <div className="hp-places">
                <div>
                  <h3>Your bank</h3>
                  <p>
                    Money, and any action or rent card if you’d rather keep its value. Banked cards are money from then
                    on and never come back to your hand. Everyone can see every bank.
                  </p>
                </div>
                <div>
                  <h3>Your properties</h3>
                  <p>
                    Properties and wildcards go face up in front of you, grouped by colour. They can’t be banked, but you
                    can pay with them.
                  </p>
                </div>
                <div>
                  <h3>The middle</h3>
                  <p>Play an action or a rent card for its effect. It goes to the discard pile afterwards.</p>
                </div>
              </div>
            </Section>

            <Section id="sets" title="Property sets">
              <p>
                Rent depends on how many cards you have in that set. A complete set charges the top number, plus{' '}
                {money(HOUSE_RENT_BONUS)} for a house and {money(HOTEL_RENT_BONUS)} more for a hotel.
              </p>
              <div className="hp-table-wrap">
                <table className="hp-table">
                  <thead>
                    <tr>
                      <th scope="col">Colour</th>
                      <th scope="col">Set size</th>
                      <th scope="col">Rent by cards held</th>
                      <th scope="col" className="hp-col-extra">Value</th>
                      <th scope="col" className="hp-col-extra">In the deck</th>
                    </tr>
                  </thead>
                  <tbody>
                    {SET_COLORS.map(color => (
                      <tr key={color}>
                        <th scope="row">
                          <span className="hp-colour">
                            <span className="hp-swatch" style={{ background: setVar(color) }} />
                            {colorDisplayNames[color]}
                          </span>
                        </th>
                        <td>{PROPERTY_SET_SIZES[color]}</td>
                        <td>
                          <span className="hp-rent">
                            {PROPERTY_RENT_VALUES[color].map((r, i) => (
                              <span key={i} className={i === PROPERTY_RENT_VALUES[color].length - 1 ? 'is-full' : ''}>{money(r)}</span>
                            ))}
                          </span>
                        </td>
                        <td className="hp-col-extra">{money(sample(color).value)}</td>
                        <td className="hp-col-extra">{properties.filter(p => p.color === color).length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="hp-aside">
                Houses and hotels can’t go on {railroads} or utilities. A property you lay down joins your unfinished set of
                that colour, or starts a new one if that set is already complete.
              </p>
            </Section>

            <Section id="wildcards" title="Wildcards">
              <div className="hp-cards">
                {twoColourWilds.slice(0, 3).map(({ card }) => (
                  <Card key={card.id} card={card} size="full" activeColor={card.colors[0]} />
                ))}
                {multiWild && <Card card={multiWild.card} size="full" />}
              </div>
              <p>
                A <strong>two-colour wildcard</strong> counts as a property of either colour. You choose when you lay it
                down, and on your turn you can move it to its other colour as often as you like without using a play.
                Moving it out of a complete set breaks that set.
              </p>
              <p>
                The <strong>multi-colour wildcard</strong> can be any colour, but it’s worth nothing: it can’t be banked and
                can’t be used to pay.
              </p>
              <ul className="hp-list">
                {twoColourWilds.map(({ card, count }) => (
                  <li key={card.id}>
                    <span className="hp-pair">
                      {card.colors.map(c => <span key={c} className="hp-swatch" style={{ background: setVar(c) }} />)}
                    </span>
                    {card.colors.map(c => colorDisplayNames[c]).join(' / ')} <Count n={count} />
                  </li>
                ))}
                {multiWild && (
                  <li>
                    <span className="hp-pair hp-rainbow" />
                    Any colour <Count n={multiWild.count} />
                  </li>
                )}
              </ul>
            </Section>

            <Section id="actions" title="Action cards">
              <p>Play an action for its effect, or bank it for the value in its corner.</p>
              <ul className="hp-actions">
                {actionsInOrder.map(({ card, count }) => (
                  <li key={card.actionType}>
                    <Card card={card} size="full" />
                    <div>
                      <h3>{ACTION_NAMES[card.actionType]} <Count n={count} /></h3>
                      <p>{ACTION_TEXT[card.actionType]()}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="hp-aside">
                You can’t play an action on yourself. Sly Deal and Forced Deal can take a house or hotel left on a set that’s
                no longer complete; it goes into the taker’s bank.
              </p>
            </Section>

            <Section id="rent" title="Charging rent">
              <div className="hp-cards">
                {[...rents.filter(r => r.card.rentType === RentType.STANDARD).slice(0, 3), ...rents.filter(r => r.card.rentType === RentType.WILD)].map(({ card }) => (
                  <Card key={card.id} card={card} size="full" />
                ))}
              </div>
              <ul className="hp-list hp-list-plain">
                <li>
                  <strong>Two-colour rent</strong>
                  {' '}({total(rents.filter(r => r.card.rentType === RentType.STANDARD))} cards).
                  Pick one of its two colours. <strong>Every other player</strong> pays.
                </li>
                <li>
                  <strong>Any-colour rent</strong>
                  {' '}({total(rents.filter(r => r.card.rentType === RentType.WILD))} cards).
                  Pick any colour and <strong>one player</strong> to pay.
                </li>
              </ul>
              <p>
                You need at least one property of the colour you charge for. The amount comes from the table under{' '}
                <a href="#sets">Property sets</a>. If you have two sets of that colour, the bigger rent counts.
                {' '}Use the <a href="/rent-calculator">rent calculator</a> to check a set with buildings or doubled rent.
              </p>
              <p>
                <strong>Double The Rent</strong> goes down with the rent card, so the pair uses 2 of your 3 plays. Only one
                can be added to a rent. A single Just Say No cancels the rent and the double together.
              </p>
            </Section>

            <Section id="paying" title="Paying up">
              <ul className="hp-list hp-list-plain">
                <li>You pay from your bank and your properties on the table, including houses and hotels. Never from your hand.</li>
                <li>You choose which cards to hand over.</li>
                <li>There’s no change. Pay with a {money(5)} card for a {money(2)} debt and the rest is gone.</li>
                <li>If you can’t cover it, you hand over everything you can. If you have nothing to pay with, you owe nothing.</li>
                <li>Properties you’re paid with go straight into your sets, keeping their colour. Houses and hotels go into your bank.</li>
              </ul>
            </Section>

            <Section id="no" title="Just Say No">
              <p>
                When someone charges you, steals from you or makes you pay, you can answer with a Just Say No and the card
                does nothing. It doesn’t use a play, and you can’t play it on your own turn except to bank it.
              </p>
              <p>
                The other player can answer your No with a No of their own, which puts the action back on. This can go back
                and forth until someone runs out. <a href="/just-say-no">See a Deal Breaker example</a>.
              </p>
              <p className="hp-aside">
                It works against rent, Debt Collector, It’s My Birthday, Sly Deal, Forced Deal and Deal Breaker. With It’s
                My Birthday and rent on everyone, each player answers for themselves.
              </p>
            </Section>

            <Section id="online" title="Playing online">
              <ul className="hp-list hp-list-plain">
                <li>
                  <strong>Making a room.</strong> One person creates a room and sends the code or link. The host picks US or
                  UK cards and starts once at least two people are in.
                </li>
                <li>
                  <strong>Playing a card.</strong> Drag it from your hand onto your properties, your bank or the middle of
                  the table. Or click it and use the buttons beside your hand.
                </li>
                <li>
                  <strong>Answering.</strong> When a card is played against you, a window opens to pay or to say no.
                  Everyone else waits until you answer.
                </li>
                <li>
                  <strong>Keeping up.</strong> The game log shows every move. Click someone’s set to see the cards in it.
                  Sound effects play when your turn starts, when an action targets you and when steals happen; turn them off with Sound in the top corner.
                </li>
                <li>
                  <strong>Refreshing or dropping out.</strong> Your seat is kept, so reopen the link to carry on. If someone
                  is gone for 15 seconds, anyone can move on without them: their turn ends, and anything they owe is paid
                  for them, money first, with no Just Say No.
                </li>
                <li>
                  <strong>When it’s over.</strong> The winner’s sets stay on the table. A fresh game with the same people
                  starts once everyone has pressed Play again.
                </li>
              </ul>
            </Section>

            <Section id="editions" title="US and UK cards">
              <p>
                The rules and the deck are the same. UK cards use the London board, so Boardwalk is Mayfair and the
                railroads are stations, and money is printed without a dollar sign. Switch the cards at the top of this page
                to see either set.
              </p>
            </Section>

            <a className="ui-btn ui-btn-primary hp-play" href="/#play">Play Monopoly Deal online free</a>
            <p className="lp-tip">Free to play, with no ads. If you’re enjoying it, <TipLink>buy me a coffee</TipLink>.</p>
            <p className="lp-foot">
              A fan project. Not affiliated with or endorsed by Hasbro, which owns Monopoly and Monopoly Deal.
            </p>
          </article>
        </div>
      </div>
    </div>
  );
}
