import styled from '@emotion/styled';
import { useTranslate } from 'i18n-calypso';

const WpcomGiftNextStepsWrapper = styled.div`
	background: ${ ( props ) => props.theme.colors.surface };
	border: 1px solid ${ ( props ) => props.theme.colors.borderColorLight };
	margin: 0;
	padding: 24px;
`;

const WpcomGiftNextStepsHeader = styled.h3`
	font-size: 14px;
	font-weight: ${ ( props ) => props.theme.weights.bold };
	margin-bottom: 8px;
`;

const WpcomGiftNextStepsList = styled.ol`
	margin: 0;
	margin-inline-start: 1.25em;
	font-size: 14px;

	li {
		margin-bottom: 4px;
		overflow-wrap: break-word;
	}

	li:last-child {
		margin-bottom: 0;
	}
`;

export default function WpcomGiftNextSteps() {
	const translate = useTranslate();

	return (
		<WpcomGiftNextStepsWrapper className="wpcom-gift-next-steps">
			<WpcomGiftNextStepsHeader>{ translate( 'What happens next' ) }</WpcomGiftNextStepsHeader>
			<WpcomGiftNextStepsList>
				<li>{ translate( 'We email the gift to the recipient right after you pay.' ) }</li>
				<li>{ translate( 'They log in or sign up. No checkout, no payment details.' ) }</li>
				<li>{ translate( 'They put the gift on a new or existing site and start building.' ) }</li>
			</WpcomGiftNextStepsList>
		</WpcomGiftNextStepsWrapper>
	);
}
