export interface PasswordValidationResponse {
	passed: boolean;
	test_results: {
		failed: {
			explanation: string;
		}[];
	};
}
