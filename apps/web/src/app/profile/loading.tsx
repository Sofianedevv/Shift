import { Skeleton } from '../../components/skeleton';

export default function Loading() {
  return <Skeleton label="Chargement du profil…" heights={[220, 420, 220]} />;
}
