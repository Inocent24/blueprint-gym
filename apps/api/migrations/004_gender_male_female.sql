-- Owner request: gender is only Male or Female (or not set).
UPDATE members SET gender = NULL WHERE gender = 'other';
