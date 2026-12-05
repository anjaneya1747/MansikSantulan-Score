import joblib
import pandas as pd
from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from typing import Literal
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent     # folder that contains main.py, index.html, style.css, script.js

model = joblib.load(BASE_DIR / 'Mental_Health_Model.pkl')
top_countries = ['Other','India','USA','Canada','Australia','UK','Germany','Mexico','Turkey','France']

app = FastAPI()

app.add_middleware(
    CORSMiddleware,                #To connect Backend and Frontend
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


#1. First pydantic model           #Data valid hai ya nhi ye batayga
class StudentData(BaseModel):
    Age: int = Field(..., ge=10, le=100)
    Gender: Literal['Male', 'Female', 'Other']
    Country: str
    Academic_Level: Literal['Undergraduate', 'Graduate', 'High School']
    Most_Used_Platform: Literal[ 'Facebook','LinkedIn', 'Instagram','Snapchat','Twitter', 'YouTube','TikTok',  'LINE', 'KakaoTalk','VKontakte','WhatsApp','WeChat']
    Purpose_Of_Use: Literal['Networking', 'Education', 'Entertainment', 'News']
    Avg_Daily_Usage_Hours: float = Field(..., ge=0, le=24)
    Daily_Unlocks: int = Field(..., ge=0)
    Study_Hours: float = Field(..., ge=0, le=24)
    Physical_Activity_Hours: float = Field(..., ge=0, le=24)
    Sleep_Hours_Per_Night: float = Field(..., ge=0, le=24)
    Stress_Level: Literal['Low', 'Medium', 'High', 'Very High']

#Describe what we send back
class PredictionResponse(BaseModel):
    predicted_Mental_Health_Score: float


#Frontend files: open http://127.0.0.1:8000 in the browser to see the website.
#Only these three files are served, so the model (.pkl) and main.py stay private.
@app.get('/', include_in_schema=False)
def home():
    return FileResponse(BASE_DIR / 'index.html')

@app.get('/style.css', include_in_schema=False)
def styles():
    return FileResponse(BASE_DIR / 'style.css', media_type='text/css')

@app.get('/script.js', include_in_schema=False)
def scripts():
    return FileResponse(BASE_DIR / 'script.js', media_type='application/javascript')

@app.post('/predict', response_model=PredictionResponse)
def predict(data: StudentData):

    Country_Group = data.Country if data.Country in top_countries else "Other"

    input_row = pd.DataFrame([{
        'Age': data.Age,
        'Gender': data.Gender,
        'Country': data.Country,
        'Academic_Level': data.Academic_Level,
        'Most_Used_Platform': data.Most_Used_Platform,
        'Purpose_Of_Use': data.Purpose_Of_Use,
        'Avg_Daily_Usage_Hours': data.Avg_Daily_Usage_Hours,
        'Daily_Unlocks': data.Daily_Unlocks,
        'Study_Hours': data.Study_Hours,
        'Physical_Activity_Hours': data.Physical_Activity_Hours,
        'Sleep_Hours_Per_Night': data.Sleep_Hours_Per_Night,
        'Stress_Level':data.Stress_Level,
        'Grouped_country': Country_Group
    }])

    prediction = model.predict(input_row)[0]
    return PredictionResponse(predicted_Mental_Health_Score=round(float(prediction)))