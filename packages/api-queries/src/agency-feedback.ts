import { submitA4AFeedbackSurvey } from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';

export const a4aFeedbackSurveyMutation = () =>
	mutationOptions( {
		meta: { statId: 'a4a-feedback-survey-submit' },
		mutationFn: submitA4AFeedbackSurvey,
	} );
