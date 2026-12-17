Feature: Persisted data across app versions
	As a user
	I want my locally saved data to keep working after an app update
	So that I don't lose my texts and words

	Scenario: Existing saved data without the new default reader row still loads
		Given the application has saved data from an earlier version
		When I navigate to '/texts'
		Then 'legacy title' appears in the list
		And the 'legacy title' row is not marked Completed
		And my known words is 1
		And my difficult words is 0
		When I navigate to '/words'
		Then the word 'legacy' shows 'legacy - known - seen 0 times'
