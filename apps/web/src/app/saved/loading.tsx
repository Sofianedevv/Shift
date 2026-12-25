import { Skeleton } from '../../components/skeleton';

export default function Loading() {
  return <Skeleton label="Chargement des offres gardées…" heights={[72, 128, 128, 128]} />;
}
