import { useAuthStore } from '@/store/authStore';
import {
  ownerOf,
  type SavedTrip,
  useSavedTripsStore,
} from '@/store/savedTripsStore';
import { useToastStore } from '@/store/toastStore';

/**
 * Trips saved on THIS BROWSER only (the heart on a trek card, and trips saved
 * before plans moved to the API). They are never sent to the server. Saved
 * Plan My Trip plans live in `lib/trips.ts`.
 */
export type NewTrip = Omit<SavedTrip, 'savedAt' | 'owner'>;

export async function createLocalTrip(trip: NewTrip): Promise<void> {
  const owner = ownerOf(useAuthStore.getState().user);
  if (!owner) throw new Error('Sign in to save a trip.');

  useSavedTripsStore.getState().saveTrip({ ...trip, owner });

  const stored = useSavedTripsStore
    .getState()
    .trips.some((saved) => saved.id === trip.id && saved.owner === owner);
  if (!stored) throw new Error('The trip was not stored.');
}

/**
 * Saves a trip on this browser and reports the outcome in a toast; a failure
 * offers a retry. `onSaving` mirrors the in-flight state for buttons.
 */
export async function saveLocalTripWithFeedback(
  trip: NewTrip,
  onSaving?: (saving: boolean) => void,
): Promise<boolean> {
  const { showToast } = useToastStore.getState();
  onSaving?.(true);

  try {
    await createLocalTrip(trip);
    showToast({
      title: 'Trip saved',
      description: 'Find it any time under Saved Trips in your account menu.',
    });
    return true;
  } catch (error) {
    console.error('Unable to save trip:', error);
    showToast({
      tone: 'error',
      title: "We couldn't save your trip",
      description: 'Something went wrong. Please try again.',
      action: {
        label: 'Retry',
        onClick: () => void saveLocalTripWithFeedback(trip, onSaving),
      },
    });
    return false;
  } finally {
    onSaving?.(false);
  }
}

/** Removes a trip saved on this browser and confirms it in a toast. */
export function removeLocalTripWithFeedback(id: string): void {
  const owner = ownerOf(useAuthStore.getState().user);
  if (!owner) return;

  useSavedTripsStore.getState().removeTrip(id, owner);
  useToastStore
    .getState()
    .showToast({ title: 'Trip removed from saved trips' });
}
