import { __, isRTL } from '@wordpress/i18n';
import { SVG, Rect, Path, Stop } from '@wordpress/primitives';

const surfaceFill = { fill: 'var(--wpds-color-background-surface-neutral-strong)' };

/**
 * The prompt from the AI tools drawing (sites/ai-tools/images), on the same ground as the
 * domain card's DomainUpsellIllustraction. Same viewBox size and scaling as that one too, so their
 * text sizes match. The ground continues past the viewBox to fill the card.
 */
export default function AiIllustration() {
	return (
		<SVG
			className="preview-site-overview__ai"
			viewBox="0 0 318 192"
			preserveAspectRatio="xMidYMid slice"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			aria-hidden="true"
		>
			<Rect x="-500" y="-404" width="1318" height="1000" style={ surfaceFill } />
			<Rect
				x="-500"
				y="-404"
				width="1318"
				height="1000"
				fill="url(#preview-site-ai-dots)"
				style={ { fillOpacity: 0.12 } }
			/>
			<Rect
				x="25"
				y="-404"
				width="268"
				height="500"
				rx="4"
				style={ { stroke: 'var(--wpds-color-stroke-surface-neutral)' } }
			/>
			<Rect
				x="43"
				y="76"
				width="232"
				height="40"
				rx="20"
				stroke="url(#preview-site-ai-outline)"
				style={ surfaceFill }
			/>
			<Path
				d="M74.9809 164.094L72.5243 163.246C71.5527 162.913 70.7867 162.147 70.4529 161.175L69.6055 158.718C69.4899 158.38 69.0062 158.38 68.8907 158.718L68.0433 161.175C67.7095 162.147 66.9434 162.913 65.9719 163.246L63.5152 164.094C63.1771 164.209 63.1771 164.693 63.5152 164.809L65.9719 165.656C66.9434 165.99 67.7095 166.756 68.0433 167.727L68.8907 170.184C69.0062 170.522 69.4899 170.522 69.6055 170.184L70.4529 167.727C70.7867 166.756 71.5527 165.99 72.5243 165.656L74.9809 164.809C75.319 164.693 75.319 164.209 74.9809 164.094ZM72.1134 164.633L70.8851 165.057C70.3972 165.224 70.0163 165.609 69.8494 166.093L69.4257 167.321C69.3658 167.492 69.1262 167.492 69.0662 167.321L68.6425 166.093C68.4756 165.605 68.0904 165.224 67.6068 165.057L66.3785 164.633C66.2073 164.573 66.2073 164.334 66.3785 164.274L67.6068 163.85C68.0946 163.683 68.4756 163.298 68.6425 162.814L69.0662 161.586C69.1262 161.415 69.3658 161.415 69.4257 161.586L69.8494 162.814C70.0163 163.302 70.4015 163.683 70.8851 163.85L72.1134 164.274C72.2847 164.334 72.2847 164.573 72.1134 164.633Z"
				fill="#3858E9"
				transform={ isRTL() ? 'translate( 185.75 -68.45 )' : 'translate( -6.25 -68.45 )' }
			/>
			<text
				x={ isRTL() ? 241 : 77 }
				y="100.3"
				fontSize="12px"
				style={ { fill: 'var(--wpds-color-foreground-content-neutral)' } }
			>
				{
					/* translators: example of a request someone types to an AI tool. Keep it short. */
					__( 'Add my new photos' )
				}
			</text>
			<defs>
				<pattern id="preview-site-ai-dots" patternUnits="userSpaceOnUse" width="6" height="6">
					<Path
						d="M3 2.5h.5V3H4v.5h-.5V4H3v-.5h-.5V3H3z"
						style={ { fill: 'var(--wpds-color-foreground-content-neutral)' } }
					/>
				</pattern>
				<linearGradient
					id="preview-site-ai-outline"
					x1="246"
					y1="95.5"
					x2="67"
					y2="96.5"
					gradientUnits="userSpaceOnUse"
				>
					<Stop stopColor="#3858E9" />
					<Stop offset="1" stopColor="#069E08" />
				</linearGradient>
			</defs>
		</SVG>
	);
}
