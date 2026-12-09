import { CircleCheck } from 'lucide-react';

/**
 * Right-hand panel of the sign-in and sign-up pages: a short heading and a
 * few plain benefits, above one static photo of a car from the fleet.
 */
export default function AuthArt({ title, perks, photo = '/cars/toyota-land-cruiser-prado.jpg', caption }) {
  return (
    <div className="s-auth-art s-auth-photo">
      <div className="s-auth-photo-text">
        <h2>{title}</h2>
        <div className="s-perks">
          {perks.map((p) => (
            <div key={p}><CircleCheck /> {p}</div>
          ))}
        </div>
      </div>
      <figure className="s-auth-photo-figure">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt={caption || ''} className="s-auth-photo-img" />
        {caption && <figcaption>{caption}</figcaption>}
      </figure>
    </div>
  );
}
