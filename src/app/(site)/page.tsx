export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>A place for things worth keeping.</h1>
        <p>Projects, notes, photographs and ideas, gathered with care and made to be returned to.</p>
        <svg viewBox="0 0 240 110" aria-hidden="true">
          <path d="M120 28C92 8 50 10 14 22v70c36-12 78-14 106 6 28-20 70-18 106-6V22C190 10 148 8 120 28Zv70M34 38c24-6 46-5 68 5M34 54c24-6 46-5 68 5M138 43c22-10 44-11 68-5M138 59c22-10 44-11 68-5" />
        </svg>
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
