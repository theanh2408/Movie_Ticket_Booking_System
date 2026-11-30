import logoImg from '../assets/logo-light.png';
import { cn } from '../lib/cn';

export const CineLogo = ({ className = '', size = 'md', theme = 'dark' }) => {
  const sizeMap = {
    sm: { icon: 'size-7', textCine: 'text-lg', textSub: 'text-[9px]' },
    md: { icon: 'size-9', textCine: 'text-xl', textSub: 'text-[10px]' },
    lg: { icon: 'size-12', textCine: 'text-2xl', textSub: 'text-xs' },
  };

  const currentSize = sizeMap[size] || sizeMap.md;
  const isLight = theme === 'light';

  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      <div className={cn(currentSize.icon, 'shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-white/20')}>
        <img
          src={logoImg}
          alt="Vibe Cinema Logo"
          className="size-full object-cover"
        />
      </div>
      <div className="flex flex-col leading-none">
        <span
          className={cn(
            'font-headline font-black tracking-tight',
            isLight ? 'text-slate-900' : 'text-white',
            currentSize.textCine
          )}
        >
          VIBE
          <span className={isLight ? 'text-[#005198]' : 'text-sky-300'}>
            CINEMA
          </span>
        </span>
        <span
          className={cn(
            'mt-0.5 font-headline font-medium tracking-[0.25em] uppercase',
            isLight ? 'text-slate-500' : 'text-blue-100/80',
            currentSize.textSub
          )}
        >
          CINEMA SYSTEM
        </span>
      </div>
    </div>
  );
};
