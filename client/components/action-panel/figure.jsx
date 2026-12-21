import clsx from 'clsx';

const ActionPanelFigure = ( { inlineBodyText = false, align = 'right', children } ) => {
	const figureClasses = clsx(
		'action-panel__figure',
		'left' === align ? 'align-left' : 'align-right',
		{ 'is-inline-body-text': inlineBodyText }
	);

	return <div className={ figureClasses }>{ children }</div>;
};

export default ActionPanelFigure;
