/**
 * Rotating testimonials for the signup-v3 sidebar. Quotes come from A4A's
 * signup and hosting pages. It advances on its own and pauses while the
 * pointer or keyboard focus is on it (the region itself takes focus, so
 * keyboard users can pause it too).
 * With reduced motion the quotes swap without sliding (see style.scss).
 */
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useState } from 'react';
import AvatarBen from 'calypso/assets/images/a8c-for-agencies/hosting/premier-testimonial-1.webp';
import AvatarJustin from 'calypso/assets/images/a8c-for-agencies/hosting/premier-testimonial-2.webp';
import AvatarAjit from 'calypso/assets/images/a8c-for-agencies/hosting/standard-testimonial-1.webp';
import AvatarBrian from 'calypso/assets/images/a8c-for-agencies/hosting/standard-testimonial-2.webp';
import AvatarSonia from 'calypso/assets/images/a8c-for-agencies/hosting/standard-testimonial-3.webp';
import { TESTIMONIALS } from '../../signup-v2/components/signup-wrapper/lib/testimonials';

// How long each quote stays: enough to read it at a relaxed pace.
const readingTime = ( quote: string ) => Math.max( 9000, 4000 + quote.length * 50 );

function useTestimonials() {
	const translate = useTranslate();
	return [
		{
			name: 'Lauren Robinson',
			title: translate( 'Growth Strategist, %(company)s', { args: { company: 'Big Red Jelly' } } ),
			// Signup's existing testimonial photo (a jpg, so it's imported there).
			avatar: TESTIMONIALS[ 0 ].avatar,
			quote: translate(
				'Our streamlined process, facilitated by Automattic for Agencies, enhances both website functionality and our clients’ business outcomes.'
			),
		},
		{
			name: 'Ajit Bohra',
			title: translate( 'Founder, %(company)s', { args: { company: 'LUBUS' } } ),
			avatar: AvatarAjit,
			quote: translate(
				'We aimed to provide clients with a reliable hosting service we could endorse without hesitation, ultimately resulting in satisfied clients. We found that service with WordPress.com.'
			),
		},
		{
			name: 'Brian Lalli',
			title: translate( 'President, %(company)s', { args: { company: 'Moon Rooster LLC' } } ),
			avatar: AvatarBrian,
			quote: translate(
				'WordPress.com has been crucial to my agency’s growth. Its intuitive UI allows me to quickly create sleek, functional websites for my clients, and their reliable hosting and support enable me to rest easy, knowing my sites are in good hands.'
			),
		},
		{
			name: 'Sonia Gaballa',
			title: translate( 'Partner, %(company)s', { args: { company: 'nudge.design' } } ),
			avatar: AvatarSonia,
			quote: translate(
				'WordPress.com really stands out with its exceptional performance and strong security. It’s a versatile platform that’s great for users at any skill level, and their support team is always incredibly helpful.'
			),
		},
		{
			name: 'Ben Giordano',
			title: translate( 'Founder, %(company)s', { args: { company: 'Freshy' } } ),
			avatar: AvatarBen,
			quote: translate(
				'We needed a hosting provider that was as knowledgeable about WordPress as we are. With Pressable’s affiliation with Automattic, the same people behind WordPress.com and WordPress VIP, we knew we’d found the right home for our client portfolio.'
			),
		},
		{
			name: 'Justin Barrett',
			title: translate( 'Director of Technology, %(company)s', {
				args: { company: 'Autoshop Solutions' },
			} ),
			avatar: AvatarJustin,
			quote: translate(
				'As an agency with hundreds of clients, Pressable changed the game for our ability to grow as a business and offer best-in-class products for our clients.'
			),
		},
	];
}

export default function SignupTestimonials() {
	const translate = useTranslate();
	const testimonials = useTestimonials();
	const [ current, setCurrent ] = useState( 0 );
	const [ paused, setPaused ] = useState( false );
	useEffect( () => {
		if ( paused ) {
			return;
		}
		const timer = window.setTimeout(
			() => setCurrent( ( index ) => ( index + 1 ) % testimonials.length ),
			readingTime( testimonials[ current ].quote )
		);
		return () => window.clearTimeout( timer );
	}, [ current, paused, testimonials.length ] );

	return (
		<section
			className="a4a-signup-v3-testimonials"
			aria-roledescription="carousel"
			aria-label={ translate( 'What agencies say' ) }
			// Focusable so keyboard users can pause it, like hovering does.
			// eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
			tabIndex={ 0 }
			onMouseEnter={ () => setPaused( true ) }
			onMouseLeave={ () => setPaused( false ) }
			onFocus={ () => setPaused( true ) }
			onBlur={ () => setPaused( false ) }
		>
			<div className="a4a-signup-v3-testimonials-track">
				{ testimonials.map( ( item, index ) => (
					<figure
						key={ item.name }
						className={ clsx( 'a4a-signup-v3-testimonials-slide', {
							'is-current': index === current,
							// Every change slides one way: the last quote leaves to the left.
							'is-leaving': index === ( current - 1 + testimonials.length ) % testimonials.length,
						} ) }
						aria-hidden={ index !== current }
					>
						<blockquote className="a4a-signup-v3-testimonials-bubble">
							<p>{ item.quote }</p>
						</blockquote>
						<figcaption className="a4a-signup-v3-testimonials-person">
							<span className="a4a-signup-v3-testimonials-avatar">
								<img src={ item.avatar } alt="" />
							</span>
							<span>
								<strong>{ item.name }</strong>
								<span>{ item.title }</span>
							</span>
						</figcaption>
					</figure>
				) ) }
			</div>
		</section>
	);
}
