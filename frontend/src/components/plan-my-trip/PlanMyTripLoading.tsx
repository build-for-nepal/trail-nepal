'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import {
  loadingSteps,
  type PeakuRequest,
} from '@/features/plan-my-trip/peakuCopy';

const STEP_MS = 2200;

const PlanMyTripLoading = ({
  request,
  className,
}: {
  request: PeakuRequest;
  className?: string;
}) => {
  const steps = loadingSteps(request);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setStep((current) => Math.min(current + 1, 2)),
      STEP_MS,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <section
      role="status"
      className={cn(
        'flex min-h-[420px] w-full min-w-0 flex-col items-center justify-center gap-6 rounded-2xl bg-white p-8 text-center shadow-sm',
        className,
      )}
    >
      <Image
        src="/images/mascot/peaku binoculars.png"
        alt="Peaku mascot looking through binoculars"
        width={273}
        height={250}
        priority
        className="h-auto w-[200px] max-w-full"
      />

      <div>
        <p className="font-fraunces text-lg font-semibold text-[#272922]">
          Finding your plans
        </p>
        {/* Screen readers get the heading once; the cycling text is visual. */}
        <p
          key={step}
          aria-hidden="true"
          className="mt-1 h-5 animate-fade font-poppins text-sm text-[#606359]"
        >
          {steps[step]}
        </p>
      </div>

      <div className="flex items-center gap-1.5" aria-hidden="true">
        <span className="size-2 animate-bounce rounded-full bg-[#8DC63F] [animation-delay:-0.3s] motion-reduce:animate-none" />
        <span className="size-2 animate-bounce rounded-full bg-[#8DC63F] [animation-delay:-0.15s] motion-reduce:animate-none" />
        <span className="size-2 animate-bounce rounded-full bg-[#8DC63F] motion-reduce:animate-none" />
      </div>
    </section>
  );
};

export default PlanMyTripLoading;
