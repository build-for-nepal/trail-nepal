/** The right side while Peaku is looking (board P03): placeholder blocks. */

const Bar = ({ className }: { className: string }) => (
  <span
    className={`block animate-pulse rounded-[10px] bg-line-subtle motion-reduce:animate-none ${className}`}
  />
);

const PlanMyTripLoading = () => (
  <section className="flex w-full min-w-0 flex-col gap-3.5">
    <div role="status">
      <h1 className="font-fraunces text-2xl font-semibold text-ink">
        Looking for trips
      </h1>
      <p className="font-poppins text-[13px] text-ink-muted">
        Checking month, days and difficulty…
      </p>
    </div>

    <div aria-hidden="true" className="flex flex-col gap-3.5">
      <div className="flex h-[380px] overflow-hidden rounded-[22px] bg-surface">
        <Bar className="h-full w-1/2 max-w-[520px] rounded-none" />
        <div className="flex flex-1 flex-col gap-4 p-7">
          <Bar className="h-3 w-[90px]" />
          <Bar className="h-[30px] w-[70%]" />
          <Bar className="h-3.5 w-1/2" />
          <Bar className="h-3.5 w-3/5" />
          <Bar className="h-3.5 w-[55%]" />
          <Bar className="mt-auto h-12 w-[190px] rounded-2xl" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3.5">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="flex flex-col gap-3 rounded-[22px] bg-surface p-[18px]"
          >
            <Bar className="h-[150px] w-full rounded-[14px]" />
            <Bar className="h-5 w-[55%]" />
            <Bar className="h-3 w-4/5" />
            <Bar className="h-10 w-[120px] rounded-[14px]" />
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default PlanMyTripLoading;
