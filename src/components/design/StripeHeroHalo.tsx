/** Stripe hero atmospheric gradient — light bleeding from the right edge */
export function StripeHeroHalo() {
  return (
    <>
      <div className="stripe-hero-halo" aria-hidden />
      <div
        className="pointer-events-none absolute top-0 right-0 w-[45%] h-full opacity-40"
        aria-hidden
        style={{
          background: 'linear-gradient(270deg, rgba(127, 125, 252, 0.35) 0%, transparent 70%)',
        }}
      />
    </>
  );
}
