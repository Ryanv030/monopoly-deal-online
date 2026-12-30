import type { ReactNode } from 'react';
import RentCalculator from '../components/RentCalculator';
import SiteHeader from '../components/SiteHeader';

function Guide({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="lp hp">
      <SiteHeader>
        <a href="/#play">Play free</a>
        <a href="/how-to-play">Full rules</a>
      </SiteHeader>
      <main>
        <header className="hp-hero">
          <span className="lp-pill">Quick guide</span>
          <h1>{title}</h1>
          <p className="lp-lede">{intro}</p>
          <a className="ui-btn ui-btn-primary hp-play" href="/#play">Play free with friends</a>
        </header>
        <div className="hp-body">
          <article className="hp-main hp-quick">
            {children}
            <nav className="lp-guides" aria-label="Play or learn more">
              <a className="lp-more" href="/#play">Play Monopoly Deal online</a>
              <a className="lp-more" href="/how-to-play">Full rules and card guide</a>
            </nav>
          </article>
        </div>
      </main>
    </div>
  );
}

export function TwoPlayerGuide() {
  return (
    <Guide title="Monopoly Deal for two players"
      intro="Yes, you can play Monopoly Deal with just two people. Use the full deck and race to complete three property sets of different colours.">
      <section className="hp-section">
        <h2>How to start a private game</h2>
        <p><a href="/">Create a room</a> and send the invite link to your opponent. Once both names appear in the lobby, pick US or UK cards and start. You don’t need to fill the other seats.</p>
        <p>To track wins, both players should sign in before joining. Account wins follow each player across name changes. Group wins count games with the same pair of seats. Joining as a guest creates a different pairing.</p>
      </section>
      <section className="hp-section">
        <h2>What changes with two players?</h2>
        <p>Each player still starts with five cards. Draw two at the start of your turn, or five if your hand is empty. Play up to three cards and finish with seven or fewer in hand.</p>
        <p>Cards that charge everyone have just one payer. It’s My Birthday asks your opponent for 2M. Both kinds of rent also charge one person, but the any-colour card gives you more choice over which set to use.</p>
      </section>
      <section className="hp-section">
        <h2>When should you bank a card?</h2>
        <p>Suppose you have one blue property and an empty bank. Your opponent collects 2M. If the blue property is all you have on the table, you lose it and get no change. Banking a 2M card first would let you keep the property.</p>
        <p>Before spending your last play on a property, check what you could afford to lose. A card in your hand can’t pay rent. A banked action can pay, but you can’t use its action later.</p>
        <p>Once you complete a set, Sly Deal and Forced Deal can’t touch it. A <a href="/just-say-no">Just Say No can stop Deal Breaker</a> from taking the whole set.</p>
      </section>
    </Guide>
  );
}

export function JustSayNoGuide() {
  return (
    <Guide title="Just Say No in Monopoly Deal"
      intro="You can use Just Say No to stop Deal Breaker, rent or another action aimed at you. Your opponent can answer with a Just Say No of their own.">
      <section className="hp-section">
        <h2>Can Just Say No stop Deal Breaker?</h2>
        <p>Yes. Say you’ve completed the orange set and added a house. Your opponent plays Deal Breaker. Here’s who keeps the set at each step.</p>
        <ol className="hp-steps">
          <li><span className="lp-num">1</span><h3>You say no</h3><p>The steal is cancelled. The orange set and house stay with you.</p></li>
          <li><span className="lp-num">2</span><h3>They say no</h3><p>The steal is back on. If you stop here, they take the entire set and house.</p></li>
          <li><span className="lp-num">3</span><h3>You say no again</h3><p>A second Just Say No from your hand saves the set. You’ve used two cards to defend it.</p></li>
        </ol>
        <p>Each response uses a separate card. Responding costs no plays, even when you’re the one who started the steal.</p>
      </section>
      <section className="hp-section">
        <h2>What happens to Double The Rent?</h2>
        <p>If a player <a href="/rent-calculator">doubles 3M rent to 6M</a>, one Just Say No cancels your entire 6M payment. You don’t owe the original 3M. If the player counters your response and you accept, the full 6M is due.</p>
        <p>When a <a href="/how-to-play#rent">rent card</a> charges everyone, your answer protects only you. Other players still pay or defend themselves.</p>
      </section>
      <section className="hp-section">
        <h2>Can you stop someone from winning?</h2>
        <p>Only if you can block the action that gives them the win. You can stop them stealing a complete set from you. You can’t stop them laying down a property from their own hand or completing a set by moving a wildcard.</p>
        <p>In a <a href="/two-player">two-player game</a>, consider paying a small rent from your bank if the alternative is using your only defence against a steal.</p>
      </section>
    </Guide>
  );
}

export function RentGuide() {
  return (
    <Guide title="Monopoly Deal rent calculator"
      intro="Pick a colour and count the properties in one set, including wildcards assigned to it. Check what each opponent owes before you play your rent card.">
      <section className="hp-section">
        <h2>How much rent can I charge?</h2>
        <RentCalculator />
        <p>A two-colour rent card charges every opponent. An any-colour rent card charges one opponent of your choice. If two friends each owe 5M, you can collect 10M in total.</p>
      </section>
      <section className="hp-section">
        <h2>Do a house and hotel both count?</h2>
        <p>Yes. A complete orange set earns 5M. A house adds 3M, bringing it to 8M. Add a hotel on top and the rent rises by another 4M to 12M. Double The Rent brings that to <strong>24M per opponent</strong>.</p>
        <p>You need a complete set to add a house and a house to add a hotel. Railroads (stations in the UK) and utilities can’t have either. See the <a href="/how-to-play#sets">rent chart for all ten sets</a>.</p>
      </section>
      <section className="hp-section">
        <h2>What if someone can’t pay the full rent?</h2>
        <p>Suppose you charge 5M and your opponent has 2M in the bank and a property worth 1M. They give you both and owe nothing more. Cards in their hand stay there.</p>
        <p>If their only card on the table is worth 10M, they have to give you the whole card. There’s no change. A <a href="/just-say-no">Just Say No can cancel rent</a>, even when it’s doubled.</p>
      </section>
    </Guide>
  );
}
