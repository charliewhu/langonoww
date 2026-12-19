Feature: Offline persistence
	As a Reader
	I want my reading data saved locally
	So that I can keep reading offline

	Background:
		Given the application is loaded
		And I am offline

	Scenario: Adding and reading a Text offline persists across reload
		Given I add content 'offline' 'hola amigo'
		Then 'offline' appears in the list
		When I reload
		Then 'offline' appears in the list
		When I click the link 'offline'
		Then 'hola amigo' is visible
