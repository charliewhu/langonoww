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

	Scenario: Existing completed saved data migrates into the Spanish Language section
		Given the application has saved completed data from an earlier version
		When I navigate to '/es/texts'
		Then 'legacy completed' appears in the list
		And the 'legacy completed' row shows a Completed badge dated today
		And my known words is 1
		And my difficult words is 1
		When I navigate to '/es/words'
		Then the word 'hola' shows 'hola - known - seen 4 times'
		And the word 'amigo' shows 'amigo - difficult - seen 3 times'
		When I navigate to '/es/texts'
		And I click 'legacy completed'
		Then I am on the text page
		And 'hola amigo' is visible
		When I directly visit the completion summary for the current text
		Then the completion summary shows 1 newly known words
		And the completion summary shows 1 difficult words remaining
		And the completion summary shows 50% unfamiliar
		And the completion summary lists newly known words 'hola'
