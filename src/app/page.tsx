export default function Home() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold">Book tickets for movies, events and more</h1>
      <p className="text-neutral-600">
        Scaffold is live. Listings will load from PostgreSQL once the schema is in place.
        Check the database connection at <code>/api/health</code>.
      </p>
    </section>
  );
}
