import { Art } from "./Art";

const poem = ["There is no Frigate like a Book", "To take us Lands away", "Nor any Coursers like a Page", "Of prancing Poetry –", "This Traverse may the poorest take", "Without oppress of Toll –", "How frugal is the Chariot", "That bears the Human Soul –"];

export default function Home() {
  return (
    <>
      <section className="spread">
        <div className="verso">
          <h1>A place for things worth keeping</h1>
          <p>Projects, notes, photographs and ideas, gathered with care.</p>
          <Art />
        </div>
        <figure className="recto">
          <blockquote>{poem.map((l) => <span key={l}>{l}</span>)}</blockquote>
          <figcaption>Emily Dickinson</figcaption>
        </figure>
      </section>
      <section className="story">
        <h2>The workshop</h2>
        <p className="drop">Some things begin as a small irritation or a passing curiosity. Here they are given room to become something useful, then tended and revised.</p>
      </section>
      <section className="story">
        <h2>The commonplace book</h2>
        <p>Readers once copied the lines they could not bear to lose into a single volume. This is that habit, carried on with newer tools.</p>
      </section>
    </>
  );
}
