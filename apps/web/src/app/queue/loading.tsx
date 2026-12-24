import { Skeleton } from '../../components/skeleton';

export default function Loading() {
  return <Skeleton label="Chargement des dossiers…" heights={[320, 320]} />;
}
