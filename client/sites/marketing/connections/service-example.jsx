import clsx from 'clsx';

const SharingServiceExample = ( { image, label, single = false } ) => (
	<div className={ clsx( 'sharing-service-example', { 'is-single': single } ) }>
		{ image ? (
			<div className="service-example__screenshot">
				<img src={ image.src } alt={ image.alt } />
			</div>
		) : null }
		<div className="service-example__screenshot-label">{ label }</div>
	</div>
);

export default SharingServiceExample;
