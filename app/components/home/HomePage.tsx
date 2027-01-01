import { Box, IconButton, Stack, Typography } from "@mui/material";
import FacebookIcon from "@mui/icons-material/Facebook";
import InstagramIcon from "@mui/icons-material/Instagram";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import YouTubeIcon from "@mui/icons-material/YouTube";
import SearchBox from "./SearchBox";

export default function HomePage() {
    return (
        <Box sx={{ py: 5, textAlign: "center" }}>
            <SearchBox />
            <Typography variant="h5" sx={{ py: 2 }}>
                Founded in 2015, One Stop Transport is an interest group about all things transportation,
                comprising of alumni from the School of Science and Technology, Singapore.
            </Typography>
            <Typography variant="h5" sx={{ py: 2 }}>
                We are best known for our walk-cycle-ride videos across four YouTube channels:
                3449 Hyperlapses, Alvetor Transport, TheMainTrain, and Transit Evolution.
            </Typography>
            <Typography variant="h5" sx={{ py: 2 }}>
                From bus route visuals and park connector bikethroughs to explainers and joyrides in Singapore and abroad,
                we capture every way to get around.
            </Typography>
            <Typography variant="h5" sx={{ py: 2 }}>
                This site brings our videos together with LTA DataMall tools, like bus arrivals, train schedules,
                and passenger volume visualisations, all in one interactive interface!
            </Typography>
            <Stack direction="row" sx={{ justifyContent: "center", py: 2 }}>
                <IconButton component="a" href="https://tinyurl.com/osthyperlapse"><YouTubeIcon /></IconButton>
                <IconButton component="a" href="https://www.instagram.com/onestoptransport"><InstagramIcon /></IconButton>
                <IconButton component="a" href="https://www.facebook.com/OneStopTransportSG"><FacebookIcon /></IconButton>
                <IconButton component="a" href="https://www.linkedin.com/company/one-stop-transport-sg"><LinkedInIcon /></IconButton>
            </Stack>
        </Box>
    );
}
