import { cn } from '@/lib/utils';

type LandingPhotoProps = {
  src: string;
  alt: string;
  className?: string;
  framed?: boolean;
  aspect?: 'video' | 'portrait' | 'square' | 'auto';
};

export function LandingPhoto({
  src,
  alt,
  className,
  framed = true,
  aspect = 'auto',
}: LandingPhotoProps) {
  const aspectClass =
    aspect === 'video'
      ? 'aspect-[16/10]'
      : aspect === 'portrait'
        ? 'aspect-[4/5]'
        : aspect === 'square'
          ? 'aspect-square'
          : '';

  return (
    <div
      className={cn(
        framed && 'rounded-card border border-cu-cloud bg-cu-white overflow-hidden',
        className,
      )}
    >
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={cn('w-full h-full object-cover', aspectClass)}
      />
    </div>
  );
}

export const landingImages = {
  heroWellness: '/images/landing/landing-hero-wellness.png',
  careSession: '/images/landing/landing-care-session.png',
} as const;
