import type { AnyCard, PropertyColor } from '../../../../shared/types';
import { CardType } from '../../../../shared/types';
import { colorDisplayNames } from '../../utils/colors';

/** A card as it sits on the table: a wildcard shows the colour it is used as. */
export interface TableCard {
  card: AnyCard;
  activeColor?: PropertyColor;
}

/** What a confirm pane shows. One kind per action that reaches another player. */
export type Scene =
  | { kind: 'sly'; action: AnyCard; target: TableCard; fromName: string; setColor: PropertyColor }
  | { kind: 'fd'; action: AnyCard; mine: TableCard; theirs: TableCard; theirName: string }
  | { kind: 'db'; action: AnyCard; cards: TableCard[]; setColor: PropertyColor; fromName: string }
  | { kind: 'dc'; action: AnyCard; toName: string; amount: number }
  | { kind: 'rent'; action: AnyCard; payers: string[]; amount: number; color: PropertyColor; doubled: boolean }
  | { kind: 'bday'; action: AnyCard; payers: string[]; amount: number }
  | { kind: 'jsn'; action: AnyCard; incoming: AnyCard; fromName: string; title: string; body: string; after: string };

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

/** The words for each step: the question, while it plays, and once it is sent. */
export function sceneCopy(scene: Scene, playsLeft: number) {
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
        c3: ['Sent!', `${cap(name)} is on its way to you. ${from} has a moment to answer with Just Say No.`],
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
        c3: ['Sent!', `${cap(theirs)} is on its way to you and ${mine} to ${who}. ${who} has a moment to answer with Just Say No.`],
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
        c3: ['Sent!', `The ${color} set is on its way to you. ${scene.fromName} has a moment to answer with Just Say No.`],
      };
    }
    case 'dc':
      return {
        title: 'Play Debt Collector?',
        body: `${scene.toName} pays you $${scene.amount}M. ${uses} ${scene.toName} can still say no.`,
        button: 'Play Debt Collector',
        c2: ['Billing…', `The bill is flying over to ${scene.toName}.`],
        c3: ['Sent!', `${scene.toName} owes you $${scene.amount}M and picks how to pay. ${scene.toName} has a moment to answer with Just Say No.`],
      };
    case 'rent': {
      const color = colorDisplayNames[scene.color].toLowerCase();
      const many = scene.payers.length > 1;
      const who = many ? 'Everyone' : scene.payers[0];
      return {
        title: `Charge ${color} rent?`,
        body: `${who} pays you $${scene.amount}M for your ${color} set${scene.doubled ? ', doubled' : ''}. ${uses} ${many ? 'Each player' : who} can still say no.`,
        button: 'Charge rent',
        c2: ['Collecting…', many ? 'A bill is bouncing off to every player.' : `A bill is bouncing over to ${who}.`],
        c3: ['Sent!', many
          ? `${nameList(scene.payers)} each owe you $${scene.amount}M. Each has a moment to answer with Just Say No.`
          : `${who} owes you $${scene.amount}M. ${who} has a moment to answer with Just Say No.`],
      };
    }
    case 'bday': {
      const many = scene.payers.length > 1;
      return {
        title: "Play It's My Birthday?",
        body: `${many ? 'Everyone pays' : `${scene.payers[0]} pays`} you $${scene.amount}M. ${uses} ${many ? 'Each player' : scene.payers[0]} can still say no.`,
        button: "Play It's My Birthday",
        c2: ['Party time…', many ? 'A balloon is floating off to every player.' : `A balloon is floating over to ${scene.payers[0]}.`],
        c3: ['Sent!', many
          ? `${nameList(scene.payers)} each owe you $${scene.amount}M. Each has a moment to answer with Just Say No.`
          : `${scene.payers[0]} owes you $${scene.amount}M. They have a moment to answer with Just Say No.`],
      };
    }
    case 'jsn':
      return {
        title: scene.title,
        body: scene.body,
        button: 'Just Say No',
        c2: ['Nope…', `It's going straight back to ${scene.fromName}.`],
        c3: ['Blocked!', scene.after],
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
