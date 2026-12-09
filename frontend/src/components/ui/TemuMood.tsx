import type { TemuMoodName } from '../../features/auth/types'

interface TemuMoodProps {
  mood: TemuMoodName
  size?: number
  className?: string
  alt?: string
}

export function TemuMood({
  mood,
  size = 80,
  className = '',
  alt,
}: TemuMoodProps) {
  return (
    <img
      src={`/mascots/temu-${mood}.svg`}
      width={size}
      height={size}
      alt={alt ?? `Temu ${mood}`}
      className={`select-none object-contain ${className}`}
      draggable={false}
    />
  )
}
