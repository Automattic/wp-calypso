import ConnectDomainStepProgress from './connect-domain-step-progress';

import './style.scss';

/**
 * @param {{ className?: string; heading?: string; progressStepList: Object; pageSlug: string; stepContent?: import('react').ReactNode; }} props
 */
export default function ConnectDomainStepWrapper( {
	className,
	progressStepList,
	pageSlug,
	stepContent,
} ) {
	const StepsProgress = (
		<ConnectDomainStepProgress
			baseClassName={ className }
			steps={ progressStepList }
			pageSlug={ pageSlug }
		/>
	);
	const showProgress = Object.keys( progressStepList ).includes( pageSlug );

	return (
		<div className={ className }>
			{ showProgress && StepsProgress }
			{ stepContent }
		</div>
	);
}
