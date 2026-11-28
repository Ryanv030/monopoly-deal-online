import type { AnyCard, PropertyColor } from '../../../../shared/types';
import { CardType } from '../../../../shared/types';
import { colorDisplayNames } from '../../utils/colors';
import { money } from '../../utils/edition';

/** A card as it sits on the table: a wildcard shows the colour it is used as. */
export interface TableCard {
  card: AnyCard;
  activeColor?: PropertyColor;
}

/** What a confirm pane shows. One kind per action that reaches another player. */
export type Scene =
  | { kind: 'sly'; action: AnyCard; target: TableCard; fromName: string; setColor: PropertyColor; against?: string }
  | { kind: 'fd'; action: AnyCard; mine: TableCard; theirs: TableCard; theirName: string; against?: string }
  | { kind: 'db'; action: AnyCard; cards: TableCard[]; setColor: PropertyColor; fromName: string; against?: string }
  | { kind: 'dc'; action: AnyCard; toName: string; amount: number }
  | { kind: 'rent'; action: AnyCard; payers: string[]; amount: number; color: PropertyColor; doubled: boolean; plays?: number }
  | { kind: 'bday'; action: AnyCard; payers: string[]; amount: number }
  | { kind: 'jsn'; action: AnyCard; incoming: AnyCard; fromName: string; title: string; body: string; after: string; blocked?: boolean };

export const sceneRole = (s: Scene) =>
  s.kind === 'jsn' ? 'defend' : s.kind === 'dc' || s.kind === 'rent' || s.kind === 'bday' ? 'charge' : 'steal';

/** "Illinois Avenue", "a Green wildcard", "the house" */
export function tableCardName({ card, activeColor }: TableCard) {
  if (card.type === CardType.PROPERTY) return card.name;
  if (card.type === CardType.PROPERTY_WILDCARD) {
    return activeColor ? `a ${colorDisplayNames[activeColor]} wildcard` : 'a wildcard';
  }
  if (card.type === CardType.ACTION) return card.actionType === 'HOTEL' ? 'the hotel' : 'the house';
  return 'a card';
}

/** "Sam", "Sam and Jo", "Sam, Alex and Jo" */
export const nameList = (names: string[]) =>
  names.length <= 1 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/**
 * The words for a steal or swap someone else played on me, shown as it
 * happens. `against` is the name of the player who played it.
 */
function targetCopy(scene: Scene & { against?: string }) {
  const by = scene.against ?? 'Someone';
  const base = { title: '', body: '', button: '' };
  switch (scene.kind) {
    case 'sly': {
      const name = tableCardName(scene.target);
      return { ...base, c2: [`${by} played Sly Deal`, `${cap(name)} is making a run for it.`], c3: ['Swiped', `${cap(name)} went to ${by}.`] };
    }
    case 'fd': {
      const lost = tableCardName(scene.mine);
      const got = tableCardName(scene.theirs);
      return { ...base, c2: [`${by} played Forced Deal`, `Your ${lost} and their ${got} are trading places.`], c3: ['Swapped', `You gave ${by} ${lost} and got ${got}.`] };
    }
    case 'db': {
      const color = colorDisplayNames[scene.setColor].toLowerCase();
      return { ...base, c2: [`${by} played Deal Breaker`, `Your whole ${color} set is getting sucked away.`], c3: ['Set gone', `Your full ${color} set went to ${by}.`] };
    }
    default:
      return { ...base, c2: ['', ''], c3: ['', ''] };
  }
}

/** The words for each step: the question, while it plays, and once it is sent. */
export function sceneCopy(scene: Scene, playsLeft: number) {
  if ('against' in scene && scene.against) return targetCopy(scene);
  const uses = playsLeft > 1 ? `Uses 1 of your ${playsLeft} plays.` : 'Uses your last play.';
  switch (scene.kind) {
    case 'sly': {
      const name = tableCardName(scene.target);
      const from = scene.fromName;
      return {
        title: 'Play Sly Deal?',
        body: `You take ${name} from ${from}'s ${colorDisplayNames[scene.setColor].toLowerCase()} set. ${uses} ${from} can still say no.`,
        button: 'Play Sly Deal',
        c2: ['Swiping…', `${cap(name)} is making a run for it.`],
        c3: ['Done!', `${cap(name)} is yours now.`],
      };
    }
    case 'fd': {
      const mine = tableCardName(scene.mine);
      const theirs = tableCardName(scene.theirs);
      const who = scene.theirName;
      return {
        title: 'Play Forced Deal?',
        body: `You swap your ${mine} for ${who}'s ${theirs}. ${uses} ${who} can still say no.`,
        button: 'Play Forced Deal',
        c2: ['Swapping…', 'The two cards are trading places.'],
        c3: ['Done!', `${cap(theirs)} is yours now, and ${mine} went to ${who}.`],
      };
    }
    case 'db': {
      const color = colorDisplayNames[scene.setColor].toLowerCase();
      const names = nameList(scene.cards.map(tableCardName));
      return {
        title: 'Play Deal Breaker?',
        body: `You take ${scene.fromName}'s full ${color} set: ${names}. ${uses} ${scene.fromName} can still say no.`,
        button: 'Play Deal Breaker',
        c2: ['Breaking the deal…', `${scene.fromName}'s whole ${color} set is getting sucked your way.`],
        c3: ['Done!', `The ${color} set is yours now.`],
      };
    }
    case 'dc':
      return {
        title: 'Play Debt Collector?',
        body: `${scene.toName} pays you ${money(scene.amount)}. ${uses} ${scene.toName} can still say no.`,
        button: 'Play Debt Collector',
        c2: ['Billing…', `The bill is flying over to ${scene.toName}.`],
        c3: ['Paid!', `${scene.toName} paid up. It's in your bank.`],
      };
    case 'rent': {
      const color = colorDisplayNames[scene.color].toLowerCase();
      const usesRent = scene.plays === 2
        ? playsLeft > 2 ? `Uses 2 of your ${playsLeft} plays, with Double The Rent.` : 'Uses your last 2 plays, with Double The Rent.'
        : uses;
      const many = scene.payers.length > 1;
      const who = many ? 'Everyone' : scene.payers[0];
      return {
        title: `Charge ${color} rent?`,
        body: `${who} pays you ${money(scene.amount)} for your ${color} set${scene.doubled ? ', doubled' : ''}. ${usesRent} ${many ? 'Each player' : who} can still say no.`,
        button: 'Charge rent',
        c2: ['Collecting…', many ? 'A bill is bouncing off to every player.' : `A bill is bouncing over to ${who}.`],
        c3: ['Collected!', many ? 'Everyone has answered. What they paid is in your bank.' : `${who} paid up. It's in your bank.`],
      };
    }
    case 'bday': {
      const many = scene.payers.length > 1;
      return {
        title: "Play It's My Birthday?",
        body: `${many ? 'Everyone pays' : `${scene.payers[0]} pays`} you ${money(scene.amount)}. ${uses} ${many ? 'Each player' : scene.payers[0]} can still say no.`,
        button: "Play It's My Birthday",
        c2: ['Party time…', many ? 'A balloon is floating off to every player.' : `A balloon is floating over to ${scene.payers[0]}.`],
        c3: ['Collected!', many ? 'Everyone has answered. What they paid is in your bank.' : `${scene.payers[0]} paid up. It's in your bank.`],
      };
    }
    case 'jsn':
      return {
        title: scene.title,
        body: scene.body,
        button: 'Just Say No',
        c2: scene.blocked ? ['Blocked…', 'They played Just Say No.'] : ['Nope…', `It's going straight back to ${scene.fromName}.`],
        c3: [scene.blocked ? 'They said no' : 'Blocked!', scene.after],
      };
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const SKIP_KEY = 'monopoly-deal-skip-confirm';

/** True once the player ticked "Don't ask me to confirm again". */
export function confirmSkipped(): boolean {
  try {
    return localStorage.getItem(SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

export function rememberSkip() {
  try {
    localStorage.setItem(SKIP_KEY, '1');
  } catch {
    // Storage can be blocked; the pane just keeps asking
  }
}
