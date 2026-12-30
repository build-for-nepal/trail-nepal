import Image from 'next/image';

/** The right side while Peaku is looking (board D09): placeholder blocks. */

const Bar = ({ className }: { className: string }) => (
  <span
    className={`block animate-pulse rounded-lg bg-line-subtle motion-reduce:animate-none ${className}`}
  />
);

const CARD = 'rounded-control border border-plan-line bg-surface';

const PlanMyTripLoading = () => (
  <section className="flex w-full min-w-0 flex-col gap-4">
    <div
      role="status"
      className={`flex items-center gap-[18px] px-6 py-5 ${CARD}`}
    >
      <Image
        src="/images/mascot/peaku map.png"
        alt=""
        width={120}
        height={72}
        className="h-[72px] w-[120px] shrink-0 object-contain"
      />
      <div>
        <h1 className="font-fraunces text-2xl font-semibold text-plan-text">
          Looking for trips
        </h1>
        <p className="mt-0.5 font-poppins text-sm text-plan-muted">
          Checking your month, days and difficulty…
        </p>
      </div>
    </div>

    <div aria-hidden="true" className="flex flex-col gap-4">
      <div className={`flex h-[300px] overflow-hidden ${CARD}`}>
        {/* Darker than the page, so the photo's place does not look empty. */}
        <span className="block h-full w-2/5 max-w-[380px] animate-pulse bg-[#dfe5ef] motion-reduce:animate-none" />
        <div className="flex flex-1 flex-col gap-3.5 p-6">
          <Bar className="h-3.5 w-[140px] max-w-full" />
          <Bar className="h-7 w-[70%]" />
          <Bar className="h-3.5 w-[45%]" />
          <Bar className="h-3.5 w-full" />
          <Bar className="h-3.5 w-[85%]" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[0, 1].map((card) => (
          <div key={card} className={`flex flex-col gap-3.5 p-5 ${CARD}`}>
            <Bar className="h-3.5 w-[120px]" />
            <Bar className="h-6 w-3/4" />
            <Bar className="h-[90px] w-full" />
            <Bar className="h-3.5 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  </section>
);

export default PlanMyTripLoading;
