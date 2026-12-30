import './style.scss';

const Animate = ( { type, children } ) => (
	<div className={ `animate__${ type }` }>{ children }</div>
);

export default Animate;
